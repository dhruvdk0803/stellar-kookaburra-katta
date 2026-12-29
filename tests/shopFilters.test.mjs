import test from 'node:test';
import assert from 'node:assert/strict';
import { applyShopFilters, filtersFromParams, filtersToParams, toggleFacet, toggleCategory } from '../src/lib/shopFilters.ts';

const categories = [
  { id: 'fit', name: 'Furniture Fitting', slug: 'furniture-fitting', parent_id: null },
  { id: 'hin', name: 'Hinges', slug: 'hinges', parent_id: 'fit' },
  { id: 'fan', name: 'Fans', slug: 'fans', parent_id: null },
];
const ebco = { name: 'Ebco', slug: 'ebco' };
const havells = { name: 'Havells', slug: 'havells' };
const products = [
  { id: '1', name: 'Ebco Soft Close Hinge', price: 280, created_at: '2026-10-01', category_id: 'hin', brands: ebco },
  { id: '2', name: 'Ebco Pivot Hinge', price: 40, created_at: '2026-10-03', category_id: 'hin', brands: ebco },
  { id: '3', name: 'Havells Ceiling Fan', price: 2500, created_at: '2026-10-02', category_id: 'fan', brands: havells },
];
const run = (query) => applyShopFilters(products, categories, filtersFromParams(new URLSearchParams(query)));
const ids = (query) => run(query).results.map((product) => product.id);

test('a parent category includes its subcategories', () => {
  assert.deepEqual(ids('category=furniture-fitting'), ['2', '1']);
});

test('Hindi words, brand and price combine', () => {
  assert.deepEqual(ids('search=kabja'), ['2', '1']);
  assert.deepEqual(ids('search=kabja&min=100'), ['1']);
  assert.deepEqual(ids('brand=HAVELLS'), ['3']);
  assert.deepEqual(ids('brand=ebco&category=fans'), []);
});

test('sorting', () => {
  assert.deepEqual(ids('sort=price-asc'), ['2', '1', '3']);
  assert.deepEqual(ids('sort=price-desc'), ['3', '1', '2']);
  assert.deepEqual(ids('sort=nonsense'), ['2', '3', '1']);
});

test('facets narrow each other but not themselves', () => {
  const view = run('brand=ebco');
  assert.deepEqual(view.categories.map((category) => category.slug), ['furniture-fitting', 'hinges']);
  assert.deepEqual(view.brands.map((brand) => [brand.slug, brand.count]), [['ebco', 2], ['havells', 1]]);
});

test('filters survive a round trip through the URL, and bad prices are ignored', () => {
  const query = 'category=hinges&brand=ebco&search=soft&min=10&max=500&sort=name';
  assert.equal(filtersToParams(filtersFromParams(new URLSearchParams(query))).toString(), query);
  assert.equal(filtersFromParams(new URLSearchParams('min=abc&max=-4')).min, null);
  assert.equal(filtersFromParams(new URLSearchParams('min=abc&max=-4')).max, null);
});

test('toggling a facet ignores letter case', () => {
  assert.deepEqual(toggleFacet(['Ebco'], 'ebco'), []);
  assert.deepEqual(toggleFacet(['ebco'], 'havells'), ['ebco', 'havells']);
});

test('ticking a subcategory narrows its department, and the other way round', () => {
  const all = [
    { id: '1', name: 'Fans', slug: 'fans', parent_id: null }, { id: '2', name: 'Ceiling Fans', slug: 'ceiling-fans', parent_id: '1' },
    { id: '3', name: 'Wall Fans', slug: 'wall-fans', parent_id: '1' }, { id: '4', name: 'Lighting', slug: 'lighting', parent_id: null },
  ];
  assert.deepEqual(toggleCategory(['fans', 'lighting'], all[1], all), ['lighting', 'ceiling-fans']);
  assert.deepEqual(toggleCategory(['ceiling-fans'], all[2], all), ['ceiling-fans', 'wall-fans']);
  assert.deepEqual(toggleCategory(['ceiling-fans', 'wall-fans', 'lighting'], all[0], all), ['lighting', 'fans']);
  assert.deepEqual(toggleCategory(['ceiling-fans', 'lighting'], all[1], all), ['lighting']);
});
