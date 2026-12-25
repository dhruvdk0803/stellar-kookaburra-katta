/** Catalogue rules shared by the admin product list and editor. */
interface CategoryOption { id: string; name: string; parent_id?: string | null; parent?: { name: string } | null }

/** Slugs end up in shop links: trimmed, lower case, never with spaces. */
export const normalizeSlug = (value: string) => value.trim().toLowerCase().replace(/\s+/g, '-');

/** A first suggestion while typing a new name; the admin can still change it. */
export const suggestSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const categoryLabel = (category: CategoryOption) => (category.parent?.name ? `${category.parent.name} / ${category.name}` : category.name);

/** Categories this brand already uses, with their parents; every category for a brand with no products yet. */
export const categoriesForBrand = <C extends CategoryOption>(
  categories: C[],
  products: { brand_id?: string | null; category_id?: string | null }[],
  brandId: string,
): C[] => {
  const used = new Set(products.filter((row) => row.brand_id === brandId && row.category_id).map((row) => row.category_id as string));
  if (!used.size) return categories;
  const byId = new Map(categories.map((category) => [category.id, category]));
  [...used].forEach((id) => {
    let current = byId.get(id);
    let guard = 0;
    while (current?.parent_id && guard++ < 20) {
      used.add(current.parent_id);
      current = byId.get(current.parent_id);
    }
  });
  return categories.filter((category) => used.has(category.id));
};

/** True when `id` is `ancestorId` or sits anywhere below it. */
export const isWithinCategory = (id: string | null | undefined, ancestorId: string, byId: Map<string, CategoryOption>): boolean => {
  let current = id ? byId.get(id) : undefined;
  let guard = 0;
  while (current && guard++ < 20) {
    if (current.id === ancestorId) return true;
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return false;
};
