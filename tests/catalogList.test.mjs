import assert from 'node:assert/strict';
import test from 'node:test';
import { packProducts, unpackProducts } from '../src/lib/catalogList.ts';
import { cardPrice } from '../src/lib/homeCatalog.ts';
import { applyShopFilters, filtersFromParams } from '../src/lib/shopFilters.ts';

const fans = { id: 'c1', name: 'Fans', slug: 'fans', parent_id: null };
const havells = { name: 'Havells', slug: 'havells' };
const base = { category_id: 'c1', categories: fans, brands: havells, stock: 5, image_url: null, variants: [] };
const products = [
  { ...base, id: 'a', name: 'Havells Fan A', price: 900, created_at: '2026-10-01T10:00:00.123Z', images: ['/media/products/fans/a/01-abc.webp', '/media/x.webp'] },
  { ...base, id: 'b', name: 'Havells Fan B', price: 1200, created_at: '2026-11-01T10:00:00.000Z', images: [], image_url: 'https://example.com/b.jpg', variants: [{ type: 'size', label: 'S', price: 1200 }, { type: 'size', label: 'L', price: 1500 }, { type: 'size', label: 'M', price: 1100 }] },
  { ...base, id: 'c', name: 'Loose Part', price: 5, created_at: '2026-09-01T10:00:00.000Z', images: null, category_id: null, categories: null },
];

test('the small list gives cards, prices and filters exactly what the full one does', () => {
  const small = unpackProducts(JSON.parse(JSON.stringify(packProducts(products))));
  assert.deepEqual(small.map((row) => row.images), [['/media/products/fans/a/01-abc.webp'], ['https://example.com/b.jpg'], []]);
  assert.deepEqual(small.map(cardPrice), products.map(cardPrice));
  assert.deepEqual(small.map((row) => [row.variants.length, row.variants[0]?.type]), [[0, undefined], [3, 'size'], [0, undefined]]);
  for (const query of ['', 'category=fans', 'brand=havells&sort=price-desc', 'search=fan+b', 'min=1000', 'category=none']) {
    const filters = filtersFromParams(new URLSearchParams(query));
    const [full, light] = [products, small].map((list) => applyShopFilters(list, [fans], filters));
    assert.deepEqual(light.results.map((row) => row.id), full.results.map((row) => row.id), query);
    assert.deepEqual([light.brands, light.categories], [full.brands, full.categories], query);
  }
});
