/** What the shop's pages need from the database, each loaded once and shared by the API and the drawn pages. */
import { packProducts, SHOP_PAGE_SIZE, type ShopStart } from '../../src/lib/catalogList.ts';
import { applyShopFilters, filtersFromParams } from '../../src/lib/shopFilters.ts';
import { loadSummaries, type CatalogCache } from './catalog.ts';
import type { Db } from './db.ts';

type Row = Record<string, unknown>;
interface CategoryRow { id: string; name: string; slug: string; parent_id: string | null }

export const createShopWindow = (db: Db, cache: CatalogCache) => {
  const rows = async <T = Row>(sql: string) => (await db.query(sql)).rows as T[];
  const loaders = {
    catalog: () => loadSummaries(db, 'WHERE p.is_active ORDER BY p.id'),
    categories: () => rows<CategoryRow>('SELECT * FROM categories ORDER BY display_order, name'),
    'category-cards': () => rows('SELECT * FROM category_cards ORDER BY display_order, name'),
    'brand-cards': () => rows('SELECT * FROM brand_cards ORDER BY display_order, product_count DESC, name'),
    recent: () => loadSummaries(db, 'WHERE p.is_active AND p.stock > 0 ORDER BY p.created_at DESC, p.id LIMIT 60'),
  };
  const catalog = () => cache.get('catalog', loaders.catalog);
  const categories = () => cache.get('categories', loaders.categories);

  return {
    loaders,
    catalog,
    categories,
    categoryCards: () => cache.get('category-cards', loaders['category-cards']),
    brandCards: () => cache.get('brand-cards', loaders['brand-cards']),
    recent: () => cache.get('recent', loaders.recent),
    list: async () => packProducts(await catalog()),
    /** The first products of a shop page and its filters, worked out with the website's own rules. */
    shopStart: async (params: URLSearchParams): Promise<ShopStart> => {
      const [products, all] = await Promise.all([catalog(), categories()]);
      const view = applyShopFilters(products, all, filtersFromParams(params));
      return {
        list: packProducts(view.results.slice(0, SHOP_PAGE_SIZE)),
        total: view.results.length,
        categories: view.categories.map(({ id, name, slug, parent_id }) => ({ id, name, slug: slug ?? '', parent_id })),
        brands: view.brands,
      };
    },
  };
};
export type ShopWindow = ReturnType<typeof createShopWindow>;
