/**
 * Copies product, category and brand images into the organised media folder and
 * points the database at the copies. Safe to run again: finished images are
 * remembered in media/index.json, so after loading a fresh backup the same run
 * only updates links and fetches what is new.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Db, Queryable } from './db.ts';
import { categoryFolders, mediaFile, prepareImage, productFolder, recordImage, slugify, writeImage } from './media.ts';

interface Saved { path: string; width: number; height: number; bytes: number }
export interface ImportOptions {
  dataDir: string;
  /** Which addresses to copy. Everything else is left exactly as it is. */
  wants: (url: string) => boolean;
  /** Reads the original file. */
  fetchOriginal: (url: string) => Promise<Buffer>;
  log?: (message: string) => void;
}
export interface ImportResult { copied: number; reused: number; failed: { url: string; reason: string }[]; skipped: Record<string, number>; linksUpdated: number }

interface Place { folder: string; name: string }

/** Decides where each image belongs, from who uses it. */
const planPlaces = async (db: Queryable, wants: (url: string) => boolean) => {
  const [products, categories, brands] = await Promise.all([
    db.query<{ id: string; name: string; category_id: string | null; images: string[]; variants: { image?: unknown }[] }>('SELECT id, name, category_id, images, variants FROM products ORDER BY created_at, id'),
    db.query('SELECT id, slug, image_url FROM categories WHERE image_url IS NOT NULL'),
    db.query('SELECT id, slug, logo_url FROM brands WHERE logo_url IS NOT NULL'),
  ]);
  const skipped: Record<string, number> = {};
  const users = new Map<string, typeof products.rows>();
  const seen = new Set<string>();
  const consider = (url: unknown): url is string => {
    if (typeof url !== 'string' || !url || url.startsWith('/media/')) return false;
    if (wants(url)) return true;
    if (!seen.has(url)) { seen.add(url); const host = url.startsWith('http') ? new URL(url).host : 'this website'; skipped[host] = (skipped[host] ?? 0) + 1; }
    return false;
  };
  for (const product of products.rows) {
    // Gallery order first, then option photos that aren't in the gallery.
    for (const url of new Set([...product.images, ...product.variants.map((variant) => variant?.image)])) {
      if (consider(url)) users.set(url, [...(users.get(url) ?? []), product]);
    }
  }
  const places = new Map<string, Place>();
  const counters = new Map<string, number>();
  const numbered = (folder: string): Place => {
    const number = (counters.get(folder) ?? 0) + 1;
    counters.set(folder, number);
    return { folder, name: String(number).padStart(2, '0') };
  };
  const folders = new Map<string, string>();
  for (const [url, owners] of users) {
    const [first] = owners;
    if (owners.length > 1) {
      const shared = ['products', ...(await categoryFolders(db, first!.category_id)), '_shared'].join('/');
      places.set(url, numbered(shared));
    } else {
      if (!folders.has(first!.id)) folders.set(first!.id, await productFolder(db, first!));
      places.set(url, numbered(folders.get(first!.id)!));
    }
  }
  for (const row of categories.rows) if (consider(row.image_url) && !places.has(row.image_url)) places.set(row.image_url, { folder: 'categories', name: slugify(row.slug) });
  for (const row of brands.rows) if (consider(row.logo_url) && !places.has(row.logo_url)) places.set(row.logo_url, { folder: 'brands', name: slugify(row.slug) });
  return { places, skipped };
};

const extensionOf = (url: string) => /\.([a-z0-9]{2,5})(?:\?|$)/i.exec(url)?.[1]?.toLowerCase() ?? 'img';

export const importImages = async (db: Db, { dataDir, wants, fetchOriginal, log = () => {} }: ImportOptions): Promise<ImportResult> => {
  const indexFile = path.join(dataDir, 'media', 'index.json');
  const originals = path.join(dataDir, 'originals');
  await Promise.all([mkdir(path.dirname(indexFile), { recursive: true }), mkdir(originals, { recursive: true })]);
  const index: Record<string, Saved> = JSON.parse(await readFile(indexFile, 'utf8').catch(() => '{}'));
  const saveIndex = async () => { await writeFile(`${indexFile}.part`, JSON.stringify(index, null, 1)); await rename(`${indexFile}.part`, indexFile); };

  const { places, skipped } = await planPlaces(db, wants);
  const result: ImportResult = { copied: 0, reused: 0, failed: [], skipped, linksUpdated: 0 };
  const queue = [...places];
  const total = queue.length;
  const exists = (file: string) => readFile(file).then(() => true, () => false);

  let saving = Promise.resolve();
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [url, place] = next;
      if (index[url] && await exists(mediaFile(dataDir, index[url].path))) { result.reused += 1; continue; }
      try {
        // The untouched original is kept too: Supabase won't be there for ever.
        const original = path.join(originals, `${createHash('sha256').update(url).digest('hex').slice(0, 24)}.${extensionOf(url)}`);
        let bytes: Buffer | null = await readFile(original).catch(() => null);
        if (!bytes) { bytes = await fetchOriginal(url); await writeFile(original, bytes); }
        const image = await prepareImage(bytes, { allowSvg: true });
        index[url] = { path: await writeImage(dataDir, place.folder, place.name, image), width: image.info.width, height: image.info.height, bytes: image.full.length };
        result.copied += 1;
        if (result.copied % 100 === 0) {
          log(`${result.copied + result.reused} of ${total} done`);
          // Written one after another, so a long run that is interrupted continues where it stopped.
          saving = saving.then(saveIndex);
        }
      } catch (error) {
        result.failed.push({ url, reason: error instanceof Error ? error.message : String(error) });
      }
    }
  };
  // Four at a time keeps the computer usable and is gentle on the other side.
  try { await Promise.all(Array.from({ length: 4 }, worker)); } finally { await saving; await saveIndex(); }

  // All links change together, or none do. A failed image keeps its old, working link.
  result.linksUpdated = await db.tx(async (client) => {
    await client.query('CREATE TEMP TABLE moved (old text PRIMARY KEY, new text NOT NULL) ON COMMIT DROP');
    await client.query('INSERT INTO moved SELECT key, value->>\'path\' FROM jsonb_each($1::jsonb)', [JSON.stringify(index)]);
    let changed = 0;
    const run = async (sql: string) => { changed += (await client.query(sql)).rowCount ?? 0; };
    await run(`UPDATE products p SET images = (SELECT array_agg(coalesce(m.new, u.url) ORDER BY u.position) FROM unnest(p.images) WITH ORDINALITY u(url, position) LEFT JOIN moved m ON m.old = u.url)
      WHERE EXISTS (SELECT 1 FROM moved WHERE old = ANY (p.images))`);
    await run(`UPDATE products p SET variants = (SELECT jsonb_agg(CASE WHEN m.new IS NULL THEN v.item ELSE v.item || jsonb_build_object('image', m.new) END ORDER BY v.position)
        FROM jsonb_array_elements(p.variants) WITH ORDINALITY v(item, position) LEFT JOIN moved m ON m.old = v.item->>'image')
      WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(p.variants) v JOIN moved ON old = v->>'image')`);
    await run('UPDATE categories SET image_url = new FROM moved WHERE old = image_url');
    await run('UPDATE brands SET logo_url = new FROM moved WHERE old = logo_url');
    await run('UPDATE order_items SET product_image_snapshot = new FROM moved WHERE old = product_image_snapshot');
    for (const [url, saved] of Object.entries(index)) await recordImage(client, saved.path, saved, url);
    return changed;
  });
  return result;
};
