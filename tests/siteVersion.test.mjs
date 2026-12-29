import assert from 'node:assert/strict';
import test from 'node:test';
import { mayReload, versionIn } from '../src/lib/siteVersion.ts';

test('reads the version from the page, and copes with pages that have none', () => {
  assert.equal(versionIn('<script type="module" crossorigin src="/assets/index-Biv_U3-xSG.js"></script>'), 'index-Biv_U3-xSG.js');
  assert.equal(versionIn('<link href="/assets/index-DhCvZB5F.css">'), null);
  assert.equal(versionIn('<script type="module" src="/src/main.tsx"></script>'), null);
});

test('never reloads in the middle of a payment', () => {
  for (const path of ['/checkout', '/payment-status', '/reset-password', '/confirm-email']) assert.equal(mayReload(path), false, path);
  for (const path of ['/', '/shop', '/product/abc', '/cart', '/admin']) assert.equal(mayReload(path), true, path);
});
