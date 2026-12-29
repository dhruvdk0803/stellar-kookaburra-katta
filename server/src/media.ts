/**
 * Images live as files under DATA_DIR/media; the database stores their address.
 *
 *   products/<main category>/<subcategory>/<product>/01-1a2b3c4d.webp
 *   products/<main category>/<subcategory>/_shared/...   used by several products
 *   categories/<category>-1a2b3c4d.webp
 *   brands/<brand>-1a2b3c4d.webp
 *
 * Beside each file is a small copy for lists (name.thumb.webp). The code at the
 * end comes from the picture itself, so a changed picture always gets a new
 * address and no customer keeps seeing an old one. Moving a product to another
 * category later does not move its files: existing links must keep working.
 */
import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OutputInfo } from 'sharp';
import { one, type Queryable } from './db.ts';
import { HttpError } from './errors.ts';

export const MEDIA_FOLDERS = ['products', 'categories', 'brands'] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const FULL_SIZE = 2000;
const THUMB_SIZE = 520;
const FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heif', 'gif']);
/** Uploads wait here until their product, category or brand is saved. */
const INBOX = '_new';

/** Letters, digits and dashes only, so a name is safe in links and on any computer. */
export const slugify = (text: string, max = 60): string => {
  const slug = text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '') || 'item';
  // Windows refuses these as file or folder names.
  return /^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug) ? `${slug}-1` : slug;
};

export interface WebImage { full: Buffer; thumb: Buffer; info: OutputInfo; code: string }

/**
 * Checks an image by decoding it and makes the two web-sized copies.
 * Re-encoding also drops hidden data such as where a phone photo was taken.
 * SVG is only for our own existing logos: it is drawn to pixels, never served.
 */
export const prepareImage = async (bytes: Buffer, { allowSvg = false } = {}): Promise<WebImage> => {
  const image = sharp(bytes, { limitInputPixels: 60_000_000, failOn: 'error', ...(allowSvg ? { density: 300 } : {}) }).rotate();
  const { format } = await image.metadata();
  if (!format || !(FORMATS.has(format) || (allowSvg && format === 'svg'))) throw new Error('not an image we accept');
  const { data: full, info } = await image.clone().resize(FULL_SIZE, FULL_SIZE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  const thumb = await image.clone().resize(THUMB_SIZE, THUMB_SIZE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
  return { full, thumb, info, code: createHash('sha256').update(full).digest('hex').slice(0, 8) };
};

const thumbOf = (file: string) => file.replace(/\.webp$/, '.thumb.webp');
/** /media/a/b.webp -> the file on disk. Only for addresses built or checked here. */
export const mediaFile = (dataDir: string, url: string) => path.join(dataDir, ...url.split('/').filter(Boolean));

/** Saves both copies as `<folder>/<name>-<code>.webp` and returns the address. */
export const writeImage = async (dataDir: string, folder: string, name: string, image: WebImage): Promise<string> => {
  const url = `/media/${folder}/${name}-${image.code}.webp`;
  const file = mediaFile(dataDir, url);
  await mkdir(path.dirname(file), { recursive: true });
  await Promise.all([writeFile(file, image.full), writeFile(thumbOf(file), image.thumb)]);
  return url;
};

export const recordImage = (db: Queryable, url: string, image: { width: number; height: number; bytes: number }, sourceUrl: string | null) =>
  db.query(`INSERT INTO media (path, source_url, width, height, bytes) VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (path) DO UPDATE SET source_url = coalesce(media.source_url, excluded.source_url)`, [url, sourceUrl, image.width, image.height, image.bytes]);

/** Keeps an admin upload in the inbox until the form is saved. */
export const saveUpload = async (db: Queryable, dataDir: string, folder: MediaFolder, bytes: Buffer): Promise<string> => {
  let image: WebImage;
  try { image = await prepareImage(bytes); } catch { throw new HttpError(400, 'Choose a JPG, PNG, WebP, AVIF or GIF image.'); }
  const url = await writeImage(dataDir, `${folder}/${INBOX}`, randomUUID(), image);
  await recordImage(db, url, { width: image.info.width, height: image.info.height, bytes: image.full.length }, null);
  return url;
};

/** Folder names from the main category down, e.g. ["sunmica", "0-8mm-rockstar"]. */
export const categoryFolders = async (db: Queryable, categoryId: string | null): Promise<string[]> => {
  if (!categoryId) return ['_no-category'];
  const { rows } = await db.query(
    `WITH RECURSIVE up AS (
       SELECT id, parent_id, slug, 0 AS level FROM categories WHERE id = $1
       UNION ALL SELECT c.id, c.parent_id, c.slug, up.level + 1 FROM categories c JOIN up ON c.id = up.parent_id WHERE up.level < 20
     ) SELECT slug FROM up ORDER BY level DESC`, [categoryId]);
  return rows.length ? rows.map((row) => slugify(row.slug, 40)) : ['_no-category'];
};

/** A product's own folder. The short id keeps two products with one name apart. */
export const productFolder = async (db: Queryable, product: { id: string; name: string; category_id: string | null }): Promise<string> =>
  ['products', ...(await categoryFolders(db, product.category_id)), `${slugify(product.name)}-${product.id.slice(0, 4)}`].join('/');

const nextNumber = async (dataDir: string, folder: string): Promise<number> => {
  const names = await readdir(path.join(dataDir, 'media', ...folder.split('/'))).catch(() => [] as string[]);
  return Math.max(0, ...names.map((name) => Number(/^(\d+)-/.exec(name)?.[1] ?? 0))) + 1;
};
const isWaiting = (url: unknown): url is string => typeof url === 'string' && new RegExp(`^/media/(${MEDIA_FOLDERS.join('|')})/${INBOX}/[\\w-]+\\.webp$`).test(url);

/** Copies a waiting upload to its final place. The inbox copy goes later, so an open admin page keeps showing it. */
const file = async (db: Queryable, dataDir: string, url: string, target: string): Promise<string> => {
  const code = /-([0-9a-f]{8})\.webp$/.exec(url)?.[1] ?? randomUUID().slice(0, 8);
  const placed = `/media/${target}-${code}.webp`;
  const from = mediaFile(dataDir, url), to = mediaFile(dataDir, placed);
  await mkdir(path.dirname(to), { recursive: true });
  await Promise.all([copyFile(from, to), copyFile(thumbOf(from), thumbOf(to))]);
  await db.query(`INSERT INTO media (path, width, height, bytes) SELECT $2, width, height, bytes FROM media WHERE path = $1 ON CONFLICT (path) DO NOTHING`, [url, placed]);
  return placed;
};

/** Moves a saved product's new uploads into its own folder and updates its links. */
export const fileProductImages = async (db: Queryable, dataDir: string, productId: string): Promise<void> => {
  const product = await one<{ id: string; name: string; category_id: string | null; images: string[]; variants: Record<string, unknown>[] }>(db, 'SELECT id, name, category_id, images, variants FROM products WHERE id = $1', [productId]);
  if (!product) return;
  const waiting = [...new Set([...product.images, ...product.variants.map((variant) => variant.image)].filter(isWaiting))];
  if (!waiting.length) return;
  const folder = await productFolder(db, product);
  let number = await nextNumber(dataDir, folder);
  const moved = new Map<unknown, string>();
  for (const url of waiting) moved.set(url, await file(db, dataDir, url, `${folder}/${String(number++).padStart(2, '0')}`));
  await db.query('UPDATE products SET images = $2, variants = $3 WHERE id = $1', [
    productId,
    product.images.map((url) => moved.get(url) ?? url),
    JSON.stringify(product.variants.map((variant) => (moved.has(variant.image) ? { ...variant, image: moved.get(variant.image) } : variant))),
  ]);
};

/** The same for a category photo or a brand logo. */
export const fileSingleImage = async (db: Queryable, dataDir: string, table: 'categories' | 'brands', id: string): Promise<void> => {
  const column = table === 'brands' ? 'logo_url' : 'image_url';
  const row = await one(db, `SELECT slug, ${column} AS url FROM ${table} WHERE id = $1`, [id]);
  if (row && isWaiting(row.url)) await db.query(`UPDATE ${table} SET ${column} = $2 WHERE id = $1`, [id, await file(db, dataDir, row.url, `${table}/${slugify(row.slug)}`)]);
};

/** Removes uploads whose form was never saved, or that were filed over a day ago. */
export const clearInbox = async (db: Queryable, dataDir: string, maxAgeMs = 86_400_000): Promise<void> => {
  for (const folder of MEDIA_FOLDERS) {
    const inbox = path.join(dataDir, 'media', folder, INBOX);
    for (const name of await readdir(inbox).catch(() => [] as string[])) {
      const target = path.join(inbox, name);
      if (Date.now() - (await stat(target)).mtimeMs < maxAgeMs) continue;
      await rm(target, { force: true });
      if (!name.endsWith('.thumb.webp')) await db.query('DELETE FROM media WHERE path = $1', [`/media/${folder}/${INBOX}/${name}`]);
    }
  }
};
