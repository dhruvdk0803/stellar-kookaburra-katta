import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { importImages } from '../src/importImages.ts';
import { clearInbox, slugify } from '../src/media.ts';
import { startShop, type Shop } from './helpers.ts';

let shop: Shop, sub: string;
before(async () => {
  shop = await startShop();
  sub = (await shop.db.query(`INSERT INTO categories (name, slug, parent_id) VALUES ('Soft Close', 'Soft Close', $1) RETURNING id`, [shop.categoryId])).rows[0]!.id;
});
after(() => shop.stop());
const picture = (color: string) => sharp({ create: { width: 900, height: 600, channels: 3, background: color } }).png().toBuffer();
const add = async (name: string, images: string[], variants: object[] = []) =>
  (await shop.db.query('INSERT INTO products (name, price, brand_id, category_id, images, variants) VALUES ($1, 10, $2, $3, $4, $5) RETURNING id', [name, shop.brandId, sub, images, JSON.stringify(variants)])).rows[0]!.id as string;
const row = async (id: string) => (await shop.db.query('SELECT images, image_url, variants FROM products WHERE id = $1', [id])).rows[0]!;
const onDisk = (url: string) => existsSync(path.join(shop.dataDir, url)) && existsSync(path.join(shop.dataDir, url.replace('.webp', '.thumb.webp')));

test('photos are filed by category and product, shared ones once, and links follow', async () => {
  const [A, B, C, D, X] = ['a', 'b', 'c', 'gone', 'x'].map((name) => `https://ours.test/${name}.png`) as [string, string, string, string, string];
  const other = 'https://other.test/keep.jpg';
  const one = await add('Hinge 90° / Black', [B, A, other], [{ label: 'S', price: 1, image: C, extra: 7 }, { label: 'M', price: 2 }]);
  const two = await add('Twin One', [X, D]), three = await add('Twin Two', [X]);
  await shop.db.query('UPDATE categories SET image_url = $1 WHERE id = $2', [A, sub]);
  await shop.db.query('UPDATE brands SET logo_url = $1', ['https://ours.test/logo.svg']);
  let fetched = 0;
  const options = {
    dataDir: shop.dataDir,
    wants: (url: string) => url.startsWith('https://ours.test/'),
    fetchOriginal: async (url: string) => {
      fetched += 1;
      if (url === D) throw new Error('answered 404');
      if (url.endsWith('.svg')) return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="40"><rect width="100" height="40" fill="red"/></svg>');
      return picture({ [A]: '#a00', [B]: '#0b0', [C]: '#00c', [X]: '#111' }[url]!);
    },
  };
  const result = await importImages(shop.db, options);
  assert.deepEqual([result.copied, result.failed.map((item) => item.url), result.skipped], [5, [D], { 'other.test': 1 }]);

  const first = await row(one);
  const folder = `/media/products/hinges/soft-close/ebco-hinge-90-black-${one.slice(0, 4)}`;
  assert.match(first.images[0], new RegExp(`^${folder}/01-[0-9a-f]{8}\\.webp$`));
  assert.match(first.images[1], new RegExp(`^${folder}/02-`));
  assert.equal(first.images[2], other, 'other websites are left alone');
  assert.equal(first.image_url, first.images[0]);
  assert.match(first.variants[0].image, new RegExp(`^${folder}/03-`));
  assert.deepEqual([first.variants[0].extra, first.variants[1]], [7, { label: 'M', price: 2 }]);
  const [twin, twinTwo] = [await row(two), await row(three)];
  assert.match(twin.images[0], /^\/media\/products\/hinges\/soft-close\/_shared\/01-/);
  assert.equal(twin.images[0], twinTwo.images[0]);
  assert.equal(twin.images[1], D, 'a failed photo keeps its old link');
  const logo = (await shop.db.query('SELECT logo_url FROM brands')).rows[0]!.logo_url;
  assert.match(logo, /^\/media\/brands\/ebco-[0-9a-f]{8}\.webp$/);
  for (const url of [first.images[0], first.variants[0].image, twin.images[0], logo]) assert.ok(onDisk(url), url);

  // Loading a fresh backup brings the old links back: a second run repairs them without downloading again.
  fetched = 0;
  await shop.db.query('UPDATE products SET images = $2 WHERE id = $1', [three, [X]]);
  const again = await importImages(shop.db, options);
  assert.deepEqual([(await row(three)).images[0], again.copied, fetched], [twin.images[0], 0, 1], 'only the failed one is tried again');
});

test('admin uploads move from the inbox into the product folder when saved', async () => {
  const admin = await shop.signedIn('admin');
  const upload = async (folder: string, color: string) => {
    const edge = 'edge', body = Buffer.concat([Buffer.from(`--${edge}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`), await picture(color), Buffer.from(`\r\n--${edge}--\r\n`)]);
    return (await admin.send('POST', `/api/admin/uploads/${folder}`, body, { 'content-type': `multipart/form-data; boundary=${edge}` })).data.url as string;
  };
  const [front, back] = [await upload('products', '#123'), await upload('products', '#456')];
  assert.match(front, /^\/media\/products\/_new\//);
  const body = { name: 'Upload Lock', brand_id: shop.brandId, category_id: sub, price: 10, description: '', stock: 1, is_active: true, images: [front, back], variants: [{ label: 'A', price: 10, image: back }, { label: 'B', price: 12 }], specs: {} };
  const { data } = await admin.post('/api/admin/products', body);
  const saved = await row(data.id);
  const folder = `/media/products/hinges/soft-close/ebco-upload-lock-${data.id.slice(0, 4)}`;
  assert.ok(saved.images.every((url: string) => url.startsWith(`${folder}/`)) && saved.images.every(onDisk));
  assert.equal(saved.variants[0].image, saved.images[1]);
  assert.ok(onDisk(front), 'the open admin page can still show the upload');

  const third = await upload('products', '#789');
  await admin.send('PUT', `/api/admin/products/${data.id}`, { ...body, images: [...saved.images, third], variants: [] });
  assert.match((await row(data.id)).images[2], new RegExp(`^${folder}/03-`));

  const photo = await upload('categories', '#abc');
  await admin.send('PUT', `/api/admin/categories/${sub}`, { name: 'Soft Close', slug: 'soft-close', parent_id: shop.categoryId, image_url: photo, display_order: 0 });
  assert.match((await shop.db.query('SELECT image_url FROM categories WHERE id = $1', [sub])).rows[0]!.image_url, /^\/media\/categories\/soft-close-/);

  await clearInbox(shop.db, shop.dataDir, -1);
  assert.deepEqual(await readdir(path.join(shop.dataDir, 'media/products/_new')), []);
  assert.ok((await row(data.id)).images.every(onDisk));
});

test('folder names are always plain and safe', () => {
  assert.deepEqual(['Hinge 90° / “Black”', '../../etc', 'काम', 'CON'].map((name) => slugify(name)), ['hinge-90-black', 'etc', 'item', 'con-1']);
});
