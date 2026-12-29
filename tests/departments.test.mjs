import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { departmentArt, departmentFor } from '../src/lib/departments.ts';

const categories = [
  { id: '1', slug: 'lighting', parent_id: null }, { id: '2', slug: 'led-panels', parent_id: '1' },
  { id: '3', slug: 'apollo', parent_id: null }, { id: '4', slug: 'apollo-cpvc-fittings-pipes', parent_id: '3' },
  { id: '5', slug: 'loop-a', parent_id: '6' }, { id: '6', slug: 'loop-b', parent_id: '5' },
];

test('a subcategory uses its department pictures; an unknown one has none', () => {
  assert.equal(departmentFor('led-panels', categories).photo, departmentFor('lighting').photo);
  assert.deepEqual(departmentFor('brand-new-range', categories), {});
  assert.deepEqual([departmentFor(null), departmentFor('loop-a', categories)], [{}, {}]);
});

test('a cover photo chosen in Admin replaces the cutout', () => {
  const lighting = departmentFor('lighting');
  assert.equal(departmentArt(lighting, lighting.replaces), lighting.art);
  assert.equal(departmentArt(lighting, '/media/categories/lighting-12345678.webp'), null);
  assert.equal(departmentArt(departmentFor('brand-new-range'), '/media/x.webp'), null);
});

test('every department picture exists', () => {
  for (const slug of ['switches-and-accessories', 'sunmica', 'lighting', 'fans', 'louvers-panels', 'furniture-fitting', 'apollo-cpvc-fittings-pipes', 'digital-lock', 'digital-push-pull-lock', 'jivanjor-adhesives', 'tiling', 'kitchen-hardware', 'door-locks', 'apollo', 'ebco']) {
    const { photo, art } = departmentFor(slug);
    assert.ok(photo || art, slug);
    for (const file of [photo, art].filter(Boolean)) assert.ok(existsSync(new URL(`../public${file}`, import.meta.url)), `${slug} ${file}`);
  }
});
