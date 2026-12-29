import { useQuery } from '@tanstack/react-query';
import {
  fetchBrandCards, fetchCatalog, fetchCategories, fetchCategoryCards, fetchRecentProducts, fetchShopStart,
} from '@/api/catalog';
import { pickHomeCategories, pickNewArrivals } from '@/lib/homeCatalog';
import { unpackProducts, type ShopStart } from '@/lib/catalogList';
import { buildCategoryTree } from '@/lib/categories';

// Short stale time plus refetch on focus: something added in Admin shows up the
// next time a visitor opens or returns to the page.
const unpackShopStart = ({ list, ...rest }: ShopStart) => ({ ...rest, results: unpackProducts(list) });
const fresh = { staleTime: 60_000, refetchOnWindowFocus: true } as const;

export const useCatalog = (enabled: boolean) => useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog, select: unpackProducts, enabled, ...fresh });
/** The quick start of a shop page, used until the whole catalogue has arrived. */
export const useShopStart = (query: string, enabled: boolean) => useQuery({ queryKey: ['shop-start', query], queryFn: () => fetchShopStart(query), select: unpackShopStart, enabled, ...fresh });
export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: fetchCategories, ...fresh });
const cards = { queryKey: ['category-cards'], queryFn: fetchCategoryCards, ...fresh };
export const useBrands = () => useQuery({ queryKey: ['brand-cards'], queryFn: fetchBrandCards, ...fresh });

/** Main categories with their subcategories, for the menus. */
export const useCategoryTree = () => useQuery({ ...cards, select: buildCategoryTree });

/** Main categories for the homepage grid. */
export const useHomeCategories = () => {
  const { data: brands } = useBrands();
  // Brand names only decide which main categories are really brand folders.
  return useQuery({ ...cards, select: (rows) => pickHomeCategories(rows, (brands ?? []).map((brand) => brand.name)) });
};

export const useNewArrivals = (limit = 10) =>
  useQuery({
    queryKey: ['new-arrivals'],
    queryFn: () => fetchRecentProducts(),
    select: (rows) => pickNewArrivals(rows, limit),
    ...fresh,
  });
