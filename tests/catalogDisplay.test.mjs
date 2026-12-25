import test from 'node:test';
import assert from 'node:assert/strict';
import { displayProductName } from '../src/lib/productName.ts';
import { buildCategoryTree } from '../src/lib/categories.ts';

test('laminate names lead with the design, not the supplier code', () => {
  assert.equal(displayProductName('Rockstar 0.8mm 1715 - HG | GRETA LIGHT', 'Rockstar'), 'Greta Light, 0.8mm 1715 HG');
  assert.equal(displayProductName('Rockstar 0.8mm 1636 - HG(HZ) | PRESTON DARK', 'Rockstar'), 'Preston Dark, 0.8mm 1636 HG(HZ)');
});

test('other names only lose the brand', () => {
  assert.equal(displayProductName('Gloirio GL-1101 | Thermoluxe Premium', 'Gloirio'), 'GL-1101, Thermoluxe Premium');
  assert.equal(displayProductName('Sleek by Asian Paints Pie Cut Hinge', 'Sleek by Asian Paints'), 'Pie Cut Hinge');
  assert.equal(displayProductName('Ebco', 'Ebco'), 'Ebco');
  assert.equal(displayProductName('Rockstarter kit', 'Rockstar'), 'Rockstarter kit');
});

test('the menu tree drops brand folders and keeps their categories', () => {
  const tree = buildCategoryTree([
    { id: 'apollo', name: 'Apollo', slug: 'apollo', parent_id: null, product_count: 86 },
    { id: 'cpvc', name: 'CPVC Fittings', slug: 'cpvc', parent_id: 'apollo', product_count: 86 },
    { id: 'sun', name: 'Sunmica', slug: 'sunmica', parent_id: null, product_count: 323 },
    { id: 's08', name: '0.8mm – Rockstar', slug: 's08', parent_id: 'sun', product_count: 259 },
    { id: 's13', name: '1.3mm', slug: 's13', parent_id: 'sun', product_count: 27 },
  ]);
  assert.deepEqual(tree.map((node) => node.slug), ['sunmica', 'cpvc']);
  assert.deepEqual(tree[0].children.map((child) => child.name), ['0.8mm', '1.3mm']);
});
