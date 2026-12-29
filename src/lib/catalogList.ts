/**
 * Product lists in a small form for sending. A card needs a name, a photo, a
 * price and little else, so options shrink to their count and price range, and
 * categories and brands are written once instead of in every product.
 *
 * Shared by the website and the server. It imports nothing, so Node can load
 * it directly.
 */

export interface ProductVariant {
  label: string;
  price: number;
  image?: string;
  is_default?: boolean;
  type?: string;
}

/** The columns a product list needs. */
export interface ProductSummary {
  id: string;
  name: string;
  price: number;
  image_url?: string | null;
  images?: string[] | null;
  category_id?: string | null;
  created_at: string;
  stock?: number | null;
  variants?: ProductVariant[] | null;
  categories?: { id: string; name: string; slug: string; parent_id?: string | null } | null;
  brands?: { name: string; slug: string } | null;
}

type Category = NonNullable<ProductSummary['categories']>;
type Brand = NonNullable<ProductSummary['brands']>;
/** id, name, price, photo, category, brand, added, stock, options (0 or [kind, count, lowest, highest]) */
type Row = [string, string, number, string, number, number, number, number, 0 | [string, number, number, number]];
export interface ProductList { categories: Category[]; brands: Brand[]; products: Row[] }

const FOLDER = '/media/products/';
const shorten = (photo: string) => (photo.startsWith(FOLDER) && photo.endsWith('.webp') ? `~${photo.slice(FOLDER.length, -5)}` : photo);
const restore = (photo: string) => (photo.startsWith('~') ? `${FOLDER}${photo.slice(1)}.webp` : photo);

export const packProducts = (products: ProductSummary[]): ProductList => {
  const categories: Category[] = [];
  const brands: Brand[] = [];
  const position = <T>(list: T[], item: T | null | undefined, same: (a: T, b: T) => boolean) => {
    if (!item) return -1;
    const at = list.findIndex((other) => same(other, item));
    return at >= 0 ? at : list.push(item) - 1;
  };
  return {
    categories,
    brands,
    products: products.map((product) => {
      const prices = (product.variants ?? []).map((variant) => Number(variant.price)).filter((price) => Number.isFinite(price) && price > 0);
      return [
        product.id, product.name, Number(product.price), shorten(product.images?.find((image) => image?.trim()) ?? product.image_url ?? ''),
        position(categories, product.categories, (a, b) => a.id === b.id), position(brands, product.brands, (a, b) => a.slug === b.slug),
        Date.parse(product.created_at), Number(product.stock ?? 0),
        product.variants?.length ? [String(product.variants[0]?.type ?? ''), product.variants.length, prices.length ? Math.min(...prices) : 0, prices.length ? Math.max(...prices) : 0] : 0,
      ];
    }),
  };
};

export const unpackProducts = ({ categories, brands, products }: ProductList): ProductSummary[] =>
  products.map(([id, name, price, photo, category, brand, added, stock, options]) => {
    const image = restore(photo);
    return {
      id, name, price, stock,
      image_url: image || null,
      images: image ? [image] : [],
      category_id: categories[category]?.id ?? null,
      categories: categories[category] ?? null,
      brands: brands[brand] ?? null,
      created_at: new Date(added).toISOString(),
      variants: options ? Array.from({ length: options[1] }, (_, index) => ({ type: options[0], label: '', price: index ? options[3] : options[2] })) : [],
    };
  });

/** The start of a shop page: its first products, and everything needed for its filters. */
export interface ShopStart {
  list: ProductList;
  total: number;
  categories: { id: string; name: string; slug: string; parent_id?: string | null }[];
  brands: { name: string; slug: string; count: number }[];
}
export const SHOP_PAGE_SIZE = 24;
