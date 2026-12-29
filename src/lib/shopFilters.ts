/**
 * Shop filtering. The URL is the single source of truth, so every filtered view
 * can be shared, bookmarked and stepped through with the back button.
 *
 * Only sibling modules with explicit `.ts` specifiers are imported, so Node
 * tests can load this file directly.
 */
import {
  categorySelectionFromParams, filterNonEmptyCategories, normalizeFilterValue,
  productBrowsingCategories, productMatchesSelectedCategories, type ProductCategoryFacet,
} from './categories.ts';
import { matchesSearch } from './search.ts';

export type SortKey = 'newest' | 'price-asc' | 'price-desc' | 'name';
export const SORT_LABELS: Record<SortKey, string> = {
  newest: 'Newest first',
  'price-asc': 'Price, low to high',
  'price-desc': 'Price, high to low',
  name: 'Name, A to Z',
};

export interface ShopFilterState {
  category: string[];
  brand: string[];
  search: string;
  min: number | null;
  max: number | null;
  sort: SortKey;
}

interface ShopProduct {
  id: string;
  name: string;
  price: number;
  created_at: string;
  category_id?: string | null;
  categories?: ProductCategoryFacet | null;
  brands?: { name: string; slug: string } | null;
}

const toPrice = (value: string | null): number | null => {
  if (value === null || value.trim() === '') return null;
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? price : null;
};

export const filtersFromParams = (params: URLSearchParams): ShopFilterState => {
  const sort = params.get('sort');
  return {
    category: categorySelectionFromParams(params),
    brand: params.getAll('brand'),
    search: params.get('search')?.trim() ?? '',
    min: toPrice(params.get('min')),
    max: toPrice(params.get('max')),
    sort: sort && Object.keys(SORT_LABELS).includes(sort) ? (sort as SortKey) : 'newest',
  };
};

export const filtersToParams = (filters: ShopFilterState): URLSearchParams => {
  const params = new URLSearchParams();
  filters.category.forEach((value) => params.append('category', value));
  filters.brand.forEach((value) => params.append('brand', value));
  if (filters.search) params.set('search', filters.search);
  if (filters.min !== null) params.set('min', String(filters.min));
  if (filters.max !== null) params.set('max', String(filters.max));
  if (filters.sort !== 'newest') params.set('sort', filters.sort);
  return params;
};

export const includesFacet = (selected: string[], slug: string) =>
  selected.some((value) => normalizeFilterValue(value) === normalizeFilterValue(slug));

/** Adds the value, or removes it when already selected. */
export const toggleFacet = (selected: string[], slug: string): string[] =>
  includesFacet(selected, slug)
    ? selected.filter((value) => normalizeFilterValue(value) !== normalizeFilterValue(slug))
    : [...selected, slug];

/**
 * The matching products plus the facet lists. Facets narrow each other (a brand
 * limits the categories offered and the other way round), but never by their own
 * selection, so a choice can always be changed.
 */
export const applyShopFilters = <P extends ShopProduct, C extends ProductCategoryFacet>(
  products: P[],
  categories: C[],
  filters: ShopFilterState,
) => {
  const byId = new Map<string, ProductCategoryFacet>(categories.map((category) => [category.id, category]));
  const inBrand = (product: P) => !filters.brand.length || includesFacet(filters.brand, product.brands?.slug ?? '');
  const inCategory = (product: P) => productMatchesSelectedCategories(product, filters.category, byId);

  const found = filters.search
    ? products.filter((product) => matchesSearch(
      [
        product.name,
        product.brands?.name,
        product.categories?.name,
        byId.get(byId.get(product.category_id ?? '')?.parent_id ?? '')?.name,
      ].filter(Boolean).join(' '),
      filters.search,
    ))
    : products;

  const forBrand = found.filter(inBrand);
  const forCategory = found.filter(inCategory);

  const brandCounts = new Map<string, { name: string; slug: string; count: number }>();
  forCategory.forEach((product) => {
    if (!product.brands?.slug) return;
    const entry = brandCounts.get(product.brands.slug) ?? { name: product.brands.name, slug: product.brands.slug, count: 0 };
    entry.count += 1;
    brandCounts.set(entry.slug, entry);
  });

  const results = forBrand
    .filter(inCategory)
    .filter((product) => (filters.min === null || product.price >= filters.min) && (filters.max === null || product.price <= filters.max));
  const order: Record<SortKey, (a: P, b: P) => number> = {
    newest: (a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id),
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    name: (a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }),
  };

  return {
    results: results.sort(order[filters.sort]),
    categories: productBrowsingCategories(filterNonEmptyCategories(categories, forBrand.map((product) => product.category_id))),
    brands: [...brandCounts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
};

interface CategoryChoice { id: string; name: string; slug: string; parent_id?: string | null }

/**
 * Ticks or unticks a category. A category and its own subcategory never stay
 * ticked together: the wider one would swallow the narrower, and ticking
 * "Ceiling Fans" while looking at all fans would change nothing.
 */
export const toggleCategory = (selected: string[], row: CategoryChoice, all: CategoryChoice[]): string[] => {
  const names = (item: CategoryChoice) => (value: string) => includesFacet([value], item.slug) || includesFacet([value], item.name);
  if (selected.some(names(row))) return selected.filter((value) => !names(row)(value));

  const isInside = (item: CategoryChoice, outer: CategoryChoice): boolean => {
    let parent = item.parent_id;
    for (let depth = 0; parent && depth < 10; depth += 1) {
      if (parent === outer.id) return true;
      parent = all.find((other) => other.id === parent)?.parent_id;
    }
    return false;
  };
  const related = all.filter((item) => isInside(row, item) || isInside(item, row));
  return [...selected.filter((value) => !related.some((item) => names(item)(value))), row.slug];
};
