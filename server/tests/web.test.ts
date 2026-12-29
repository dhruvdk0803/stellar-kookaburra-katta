import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { startShop, type Shop } from './helpers.ts';

let shop: Shop, app: FastifyInstance;
before(async () => {
  shop = await startShop();
  const web = shop.context.config.WEB_DIR;
  await mkdir(path.join(web, 'assets'), { recursive: true });
  await Promise.all([writeFile(path.join(web, 'index.html'), '<title>Katta</title>'), writeFile(path.join(web, 'assets/app-abc123.js'), '1'), writeFile(path.join(web, '.secret'), 'x')]);
  app = await buildApp(shop.context) as unknown as FastifyInstance;
});
after(async () => { await app.close(); await shop.stop(); });

const get = (url: string) => app.inject({ url });

test('pages are always checked for a newer version; fingerprinted files are kept', async () => {
  for (const page of ['/', '/shop', '/product/abc', '/admin?tab=orders']) {
    const response = await get(page);
    assert.deepEqual([response.statusCode, response.headers['cache-control'], response.body], [200, 'no-cache', '<title>Katta</title>'], page);
  }
  assert.match(String((await get('/assets/app-abc123.js')).headers['cache-control']), /immutable/);
});

test('missing files are missing, and private files stay private', async () => {
  for (const address of ['/assets/old.js', '/images/none.png', '/media/none.webp', '/api/none', '/api/admin/none']) assert.equal((await get(address)).statusCode, 404, address);
  for (const address of ['/.secret', '/..%2f..%2f.env', '/assets/..%2f.secret']) assert.ok([403, 404].includes((await get(address)).statusCode), address);
  assert.equal((await get('/')).headers['x-frame-options'], 'DENY');
});

test('answers with personal data are never stored', async () => {
  const customer = await shop.signedIn();
  for (const address of ['/api/auth/me', '/api/me/orders']) assert.equal((await customer.get(address)).headers['cache-control'], 'no-store');
});

test('the request limit covers the API, never photos or pages', async () => {
  const from = (url: string) => app.inject({ url, remoteAddress: '203.0.113.9' });
  for (const address of ['/', '/assets/app-abc123.js', '/media/none.webp']) assert.equal((await from(address)).headers['x-ratelimit-limit'], undefined, address);
  const counted = await from('/api/health');
  assert.ok(Number(counted.headers['x-ratelimit-remaining']) >= 0 && counted.headers['x-ratelimit-limit']);
});
