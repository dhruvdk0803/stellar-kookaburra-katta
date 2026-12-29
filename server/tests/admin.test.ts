import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { startShop, type Shop } from './helpers.ts';

let shop: Shop, admin: Awaited<ReturnType<Shop['signedIn']>>;
before(async () => { shop = await startShop(); admin = await shop.signedIn('admin'); });
after(() => shop.stop());

const product = (extra: object = {}) => ({ name: 'Soft Close Hinge', brand_id: shop.brandId, category_id: shop.categoryId, price: 280, description: '', stock: 20, is_active: true, images: ['/images/a.jpg', '/images/b.jpg'], variants: [], specs: { Material: 'Steel' }, ...extra });

test('every admin address refuses guests and customers', async () => {
  const guest = shop.browser(), customer = await shop.signedIn();
  const id = shop.brandId;
  const calls = [['GET', '/products'], ['POST', '/products'], ['PUT', `/products/${id}`], ['PATCH', `/products/${id}/live`], ['DELETE', `/products/${id}`], ['POST', '/products/bulk'], ['GET', '/categories'], ['POST', '/categories'], ['PUT', `/categories/${id}`], ['DELETE', `/categories/${id}`], ['GET', '/brands'], ['POST', '/brands'], ['PUT', `/brands/${id}`], ['DELETE', `/brands/${id}`], ['GET', '/orders'], ['PATCH', `/orders/${id}/status`], ['GET', '/customers'], ['GET', '/discounts'], ['PUT', '/discounts'], ['POST', '/uploads/products']] as const;
  for (const [method, address] of calls) {
    assert.equal((await guest.send(method, `/api/admin${address}`, method === 'GET' ? undefined : {})).status, 401, `${method} ${address}`);
    assert.equal((await customer.send(method, `/api/admin${address}`, method === 'GET' ? undefined : {})).status, 403, `${method} ${address}`);
  }
});

test('a product goes from admin to the shop window, and back out', async () => {
  const visitor = shop.browser();
  const listed = async (id: string) => (await visitor.get('/api/catalog')).data.find((row: { id: string }) => row.id === id);
  await listed('');
  const { status, data } = await admin.post('/api/admin/products', product());
  assert.equal(status, 201);
  const seen = await listed(data.id);
  assert.deepEqual([seen.name, seen.price, seen.image_url, seen.categories.slug, seen.brands.name], ['Ebco Soft Close Hinge', 280, '/images/a.jpg', 'hinges', 'Ebco']);
  await admin.send('PUT', `/api/admin/products/${data.id}`, product({ name: 'Ebco Ebco Quiet Hinge', price: 299.5, images: ['/images/b.jpg'] }));
  const full = (await visitor.get(`/api/products/${data.id}`)).data;
  assert.deepEqual([full.name, full.price, full.image_url, full.specs.Material], ['Ebco Quiet Hinge', 299.5, '/images/b.jpg', 'Steel']);
  await admin.send('PATCH', `/api/admin/products/${data.id}/live`, { is_active: false });
  assert.deepEqual([await listed(data.id), (await visitor.get(`/api/products/${data.id}`)).status], [undefined, 404]);
  assert.equal((await admin.send('DELETE', `/api/admin/products/${data.id}`)).status, 200);
  assert.equal((await admin.send('DELETE', `/api/admin/products/${data.id}`)).status, 404);
  const log = (await shop.db.query('SELECT action FROM admin_log WHERE entity_id = $1 ORDER BY id', [data.id])).rows.map((row) => row.action);
  assert.deepEqual(log, ['product.create', 'product.update', 'product.hide', 'product.delete']);
});

test('bad product details are refused', async () => {
  for (const bad of [{ price: 0 }, { price: 10.555 }, { stock: -1 }, { stock: 1.5 }, { name: '  ' }, { images: ['javascript:alert(1)'] }, { images: ['//evil.example/a.jpg'] }, { brand_id: 'x' }, { variants: [{ label: '', price: 5 }] }]) {
    assert.equal((await admin.post('/api/admin/products', product(bad))).status, 400, JSON.stringify(bad));
  }
});

test('a deleted product stays readable on past orders', async () => {
  const customer = await shop.signedIn();
  const id = await shop.addProduct({ name: 'Old Lock' });
  const { data } = await customer.post('/api/checkout/upi', await shop.checkoutBody(customer, [{ product_id: id, quantity: 1, price: 100 }]));
  await admin.send('DELETE', `/api/admin/products/${id}`);
  const [item] = (await customer.get(`/api/me/orders/${data.dbOrderId}`)).data.order_items;
  assert.deepEqual([item.product_id, item.product_name_snapshot, item.product_image_snapshot], [null, 'Ebco Old Lock', '/images/a.jpg']);
});

test('categories cannot form a loop, and counts roll up', async () => {
  const make = async (name: string, parent_id: string | null) => (await admin.post('/api/admin/categories', { name, slug: name.toLowerCase(), parent_id, image_url: null, display_order: 0 })).data.id as string;
  const top = await make('Fitting', null), middle = await make('Doors', top), leaf = await make('Bolts', middle);
  assert.equal((await admin.send('PUT', `/api/admin/categories/${top}`, { name: 'Fitting', slug: 'fitting', parent_id: leaf, image_url: null, display_order: 0 })).status, 400);
  await admin.post('/api/admin/products', product({ name: 'Tower Bolt', category_id: leaf }));
  const cards = (await shop.browser().get('/api/categories/cards')).data as { slug: string; product_count: number; root_name: string }[];
  assert.deepEqual(['fitting', 'doors', 'bolts'].map((slug) => cards.find((card) => card.slug === slug)?.product_count), [1, 1, 1]);
  assert.equal((await admin.post('/api/admin/categories', { name: 'Again', slug: 'bolts', parent_id: null, image_url: null, display_order: 0 })).status, 409);
});

test('renaming a brand renames its products; deleting it keeps shared categories and orders', async () => {
  await shop.addProduct(); // another brand's hinge keeps the shared category in use
  const { data: brand } = await admin.post('/api/admin/brands', { name: 'Dorset', slug: 'dorset', logo_url: null, display_order: 1 });
  const { data: own } = await admin.post('/api/admin/categories', { name: 'Handles', slug: 'handles', parent_id: null, image_url: null, display_order: 0 });
  const { data: a } = await admin.post('/api/admin/products', product({ name: 'Pull', brand_id: brand.id, category_id: own.id }));
  await admin.post('/api/admin/products', product({ name: 'Shared', brand_id: brand.id }));
  await admin.send('PUT', `/api/admin/brands/${brand.id}`, { name: 'Dorset India', slug: 'dorset', logo_url: null, display_order: 1 });
  assert.equal((await shop.browser().get(`/api/products/${a.id}`)).data.name, 'Dorset India Pull');
  assert.deepEqual((await admin.send('DELETE', `/api/admin/brands/${brand.id}`)).data, { products: 2, categories: 1 });
  assert.equal((await admin.get('/api/admin/categories')).data.some((row: { slug: string }) => row.slug === 'hinges'), true);
});

test('an import batch is saved whole or not at all', async () => {
  const count = async () => (await admin.get('/api/admin/products')).data.length;
  const before = await count();
  const bad = await admin.post('/api/admin/products/bulk', [product({ name: 'Import A' }), product({ name: 'Import B', category_id: '00000000-0000-4000-8000-000000000000' })]);
  assert.deepEqual([bad.status, bad.data.error.code, await count()], [200, '23503', before]);
  assert.deepEqual((await admin.post('/api/admin/products/bulk', [product({ name: 'Import A' }), product({ name: 'Import B' })])).data, { error: null });
  assert.equal(await count(), before + 2);
});

test('discount settings keep the 5% ceiling', async () => {
  assert.equal((await admin.send('PUT', '/api/admin/discounts', { enabled: true, min_percent: 1, max_percent: 9 })).status, 400);
  assert.equal((await admin.send('PUT', '/api/admin/discounts', { enabled: true, min_percent: 1, max_percent: 3 })).status, 200);
  assert.deepEqual((await admin.get('/api/admin/discounts')).data, { enabled: true, min_percent: 1, max_percent: 3 });
});

const upload = (bytes: Buffer, name: string) => {
  const edge = 'katta-edge';
  const payload = Buffer.concat([Buffer.from(`--${edge}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: image/png\r\n\r\n`), bytes, Buffer.from(`\r\n--${edge}--\r\n`)]);
  return admin.send('POST', '/api/admin/uploads/products', payload, { 'content-type': `multipart/form-data; boundary=${edge}` });
};
test('uploads are checked, shrunk and given a small copy', async () => {
  const photo = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#a86' } }).png().toBuffer();
  const { status, data } = await upload(photo, 'photo.png');
  assert.equal(status, 201);
  assert.match(data.url, /^\/media\/products\/_new\/[\w-]+\.webp$/);
  const [full, small] = await Promise.all([shop.browser().get(data.url), shop.browser().get(data.url.replace('.webp', '.thumb.webp'))]);
  assert.deepEqual([(await sharp(full.raw).metadata()).width, (await sharp(small.raw).metadata()).width], [2000, 520]);
  assert.match(String(full.headers['cache-control']), /immutable/);
  assert.equal((await upload(Buffer.from('<svg onload="alert(1)"/>'), 'fake.png')).status, 400);
  assert.equal((await upload(Buffer.from('MZ not a picture'), '../../evil.png')).status, 400);
  assert.equal(existsSync(path.join(shop.dataDir, '..', 'evil.png')), false);
  assert.equal((await shop.browser().get('/media/../../.env')).status, 404);
});

test('the product list is compressed and re-used by browsers', async () => {
  const visitor = shop.browser();
  const zipped = await visitor.get('/api/catalog', { 'accept-encoding': 'gzip' });
  assert.equal(zipped.headers['content-encoding'], 'gzip');
  assert.ok(Array.isArray(JSON.parse(gunzipSync(zipped.raw).toString())));
  assert.equal((await visitor.get('/api/catalog', { 'if-none-match': String(zipped.headers.etag) })).status, 304);
});

test('search understands Hindi words and treats symbols as plain text', async () => {
  await admin.post('/api/admin/products', product({ name: 'Hydraulic Hinge 165' }));
  const find = async (q: string) => (await shop.browser().get(`/api/search?q=${encodeURIComponent(q)}`)).data as { name: string }[];
  assert.ok((await find('kabja 165')).some((row) => row.name === 'Ebco Hydraulic Hinge 165'));
  assert.deepEqual(await find('%'), []);
  assert.deepEqual(await find("'; DROP TABLE products; --"), []);
});

test('reviews need a sign-in and a real product', async () => {
  const id = await shop.addProduct(), customer = await shop.signedIn();
  assert.equal((await shop.browser().post(`/api/products/${id}/reviews`, { rating: 5, comment: 'Good' })).status, 401);
  assert.equal((await customer.post(`/api/products/${id}/reviews`, { rating: 9, comment: 'Good' })).status, 400);
  assert.equal((await customer.post(`/api/products/${id}/reviews`, { rating: 4, comment: ' Good ' })).data.comment, 'Good');
  const [review] = (await shop.browser().get(`/api/products/${id}/reviews`)).data;
  assert.deepEqual(Object.keys(review).sort(), ['comment', 'created_at', 'id', 'product_id', 'rating']);
});
