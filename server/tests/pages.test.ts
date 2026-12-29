import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { brotliDecompressSync } from 'node:zlib';
import type { FastifyInstance } from 'fastify';
import { unpackProducts } from '../../src/lib/catalogList.ts';
import { buildApp } from '../src/app.ts';
import { startShop, type Shop } from './helpers.ts';

let shop: Shop, app: FastifyInstance, id: string;
before(async () => {
  shop = await startShop();
  const web = shop.context.config.WEB_DIR, drawer = path.join(web, '..', 'dist-server');
  await Promise.all([mkdir(path.join(web, 'assets'), { recursive: true }), mkdir(path.join(web, '.vite'), { recursive: true }), mkdir(drawer, { recursive: true })]);
  await Promise.all([
    writeFile(path.join(web, 'index.html'), '<html><head>\n<title>Katta</title>\n<meta name="description" content="Usual" />\n<script type="module" crossorigin src="/assets/index-aaa111.js"></script><link rel="stylesheet" crossorigin href="/assets/index-c1.css"></head><body><div id="root"></div></body></html>'),
    writeFile(path.join(web, 'assets/anek-latin-x1.woff2'), 'font'), writeFile(path.join(web, 'assets/index-c1.css'), '.a{color:red}'), writeFile(path.join(web, 'assets/index-aaa111.js'), '1'), writeFile(path.join(web, 'assets/index-aaa111.js.br'), 'tight'),
    writeFile(path.join(web, '.vite/manifest.json'), JSON.stringify({ 'src/pages/Shop.tsx': { file: 'assets/Shop-1.js', imports: ['_card'] }, _card: { file: 'assets/card-1.js', imports: ['index.html'] }, 'index.html': { file: 'assets/index-aaa111.js' } })),
    writeFile(path.join(drawer, 'package.json'), '{"type":"module"}'),
    // Stands in for the real website: shows which data it was given.
    writeFile(path.join(drawer, 'entry-server.js'), `
      const pages = [['/', 'home'], ['/shop', 'src/pages/Shop.tsx'], ['/product/:id', 'product'], ['/about', 'about']];
      export const serverPage = (path) => { const hit = pages.find(([pattern]) => pattern === path || (pattern === '/product/:id' && path.startsWith('/product/'))); return hit && { path: hit[0], file: hit[1] }; };
      export const render = async (url, data) => { if (url === '/about') throw new Error('broken'); return { html: '<main>' + url.replace(/&/g, '&amp;') + ' ' + data.map((item) => item.key.join(':')).join(' ') + '</main>', title: 'Drawn $& page' }; };`),
  ]);
  id = await shop.addProduct({ price: 100, stock: 3, variants: [{ label: 'S', price: 80, type: 'size' }, { label: 'L', price: 150, type: 'size' }] });
  await shop.db.query('UPDATE products SET description = $2 WHERE id = $1', [id, 'Strong </script><b>hinge']);
  app = await buildApp(shop.context) as unknown as FastifyInstance;
});
after(async () => { await app.close(); await shop.stop(); });
const get = (url: string, headers: Record<string, string> = {}) => app.inject({ url, headers });
const dataIn = (html: string) => JSON.parse(/id="page-data">(.*?)<\/script>/s.exec(html)![1]!) as { key: unknown[]; data: any }[];

test('pages arrive finished, with their data, code and letters announced', async () => {
  const response = await get('/shop?utm_source=ad&sort=name');
  assert.equal(response.statusCode, 200);
  assert.match(response.body, /<div id="root"><main>\/shop\?sort=name category-cards brand-cards categories shop-start:sort=name<\/main><\/div>/);
  assert.match(response.body, /<title>Drawn \$&amp; page<\/title>/);
  assert.match(response.body, /<style>\.a\{color:red\}<\/style>/);
  assert.ok(!response.body.includes('rel="stylesheet"'));
  assert.match(response.body, /rel="preload" as="font"[^>]*anek-latin-x1/);
  assert.deepEqual([...response.body.matchAll(/modulepreload" fetchpriority="low" crossorigin href="([^"]+)"/g)].map((match) => match[1]), ['/assets/Shop-1.js', '/assets/card-1.js']);
  assert.equal((await get('/')).statusCode, 200);
});

test('a product page describes the product for search engines and shared links, safely', async () => {
  const { body, statusCode } = await get(`/product/${id}`);
  assert.equal(statusCode, 200);
  assert.ok(!body.includes('</script><b>'), 'text from the database can never end the script');
  const facts = JSON.parse(/ld\+json">(.*?)<\/script>/s.exec(body)![1]!);
  assert.deepEqual([facts.offers.lowPrice, facts.offers.highPrice, facts.offers.priceCurrency, facts.offers.availability], [80, 150, 'INR', 'https://schema.org/InStock']);
  assert.equal(dataIn(body).find((item) => item.key[0] === 'product')!.data.id, id);
  for (const missing of ['/product/nothing', '/product/00000000-0000-4000-8000-000000000000']) assert.equal((await get(missing)).statusCode, 404, missing);
});

test('a change in Admin shows on the very next visit', async () => {
  await get(`/product/${id}`);
  await shop.db.query('UPDATE products SET price = 60 WHERE id = $1', [id]);
  shop.context.catalog.clear();
  assert.equal(Number(dataIn((await get(`/product/${id}`)).body).find((item) => item.key[0] === 'product')!.data.price), 60);
});

test('if a page cannot be drawn, or is private, the browser draws it', async () => {
  for (const address of ['/about', '/cart', '/account', '/admin']) {
    const { body, statusCode } = await get(address);
    assert.deepEqual([statusCode, body.includes('<div id="root"></div>')], [200, true], address);
  }
  assert.equal((await get('/projects/2')).headers.location, '/ideas');
});

test('answers are compressed, and unchanged ones are not sent again', async () => {
  const response = await get('/shop', { 'accept-encoding': 'gzip, br' });
  assert.equal(response.headers['content-encoding'], 'br');
  assert.match(brotliDecompressSync(response.rawPayload).toString(), /<main>/);
  assert.equal((await get('/shop', { 'if-none-match': String(response.headers.etag) })).statusCode, 304);
  assert.equal((await get('/assets/index-aaa111.js', { 'accept-encoding': 'br' })).body, 'tight');
  assert.deepEqual((await get('/api/version')).json(), { version: '/assets/index-aaa111.js', commit: '' });
});

test('the quick start and the small list agree with the full catalogue', async () => {
  const [start, list, full] = await Promise.all(['/api/shop?sort=name', '/api/catalog/list', '/api/catalog'].map(async (address) => (await get(address)).json()));
  assert.equal(start.total, full.length);
  assert.deepEqual(unpackProducts(list).map((row) => [row.id, row.name, row.price]), full.map((row: any) => [row.id, row.name, Number(row.price)]));
  assert.equal((await get('/api/shop?search=nothing-like-this')).json().total, 0);
});
