// npm run images                     copies photos from Supabase and the website folder
// npm run images -- --also=host.com  also copies from that site (needs its owner's permission)
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../src/config.ts';
import { createDb } from '../src/db.ts';
import { importImages } from '../src/importImages.ts';

const config = loadConfig();
const hosts = new Set(['jcqqepifotecmrjdyeup.supabase.co', ...process.argv.slice(2).flatMap((arg) => (arg.startsWith('--also=') ? [arg.slice(7)] : []))]);
const publicDir = path.resolve(import.meta.dirname, '../../public');
const MAX_BYTES = 40 * 1024 * 1024;

const fetchOriginal = async (url: string): Promise<Buffer> => {
  if (url.startsWith('/images/')) {
    const file = path.join(publicDir, decodeURIComponent(url));
    if (!file.startsWith(path.join(publicDir, 'images'))) throw new Error('outside the images folder');
    return readFile(file);
  }
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error(`answered ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > MAX_BYTES) throw new Error('too large');
      return bytes;
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
};

// Covers that used to be written into the website's code. A photo chosen in Admin always wins.
const COVERS: [slug: string, url: string][] = [
  ['furniture-fitting', '/images/categories/furniture-fitting.jpg'],
  ['sunmica', '/images/products/rockstar_premium/1659-sf-mochoa.png'],
  ['apollo-cpvc-fittings-pipes', 'https://jcqqepifotecmrjdyeup.supabase.co/storage/v1/object/public/product-images/products/f32046ae-a4f3-4280-9b6b-a1b394193865.png'],
];

const db = createDb(config.DATABASE_URL);
try {
  for (const [slug, url] of COVERS) await db.query("UPDATE categories SET image_url = $2 WHERE slug = $1 AND coalesce(image_url, '') = ''", [slug, url]);
  const result = await importImages(db, {
    dataDir: config.DATA_DIR,
    wants: (url) => url.startsWith('/images/') || (/^https:\/\//.test(url) && hosts.has(new URL(url).host)),
    fetchOriginal,
    log: console.log,
  });
  console.log(`${result.copied} copied, ${result.reused} already there, ${result.linksUpdated} records updated.`);
  for (const [host, count] of Object.entries(result.skipped)) console.log(`Left alone: ${count} from ${host}`);
  result.failed.forEach(({ url, reason }) => console.log(`FAILED ${url}: ${reason}`));
  if (result.failed.length) process.exitCode = 1;
} finally { await db.close(); }
