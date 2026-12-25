import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';
import ProductGrid from '@/components/product/ProductGrid';
import ShopFilters from '@/components/shop/ShopFilters';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useCatalog, useCategories } from '@/hooks/useCatalog';
import { categoryShopUrl } from '@/lib/catalog';
import { productCategoryLabel } from '@/lib/categories';
import { categoryDisplayName } from '@/lib/homeCatalog';
import { formatRupees } from '@/lib/money';
import { applyShopFilters, filtersFromParams, filtersToParams, includesFacet, SORT_LABELS, type ShopFilterState, type SortKey } from '@/lib/shopFilters';
import { whatsappLink } from '@/lib/site';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 24;

const Shop = () => {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const filters = useMemo(() => filtersFromParams(new URLSearchParams(query)), [query]);
  const catalog = useCatalog();
  const categoryQuery = useCategories();
  const [visible, setVisible] = useState(PAGE_SIZE);
  useEffect(() => setVisible(PAGE_SIZE), [query]);

  const loading = catalog.isPending || categoryQuery.isPending;
  const failed = !catalog.data && catalog.isError;
  const view = useMemo(
    () => applyShopFilters(catalog.data ?? [], categoryQuery.data ?? [], filters),
    [catalog.data, categoryQuery.data, filters],
  );
  const total = view.results.length;

  const update = (patch: Partial<ShopFilterState>) => setParams(filtersToParams({ ...filters, ...patch }), { preventScrollReset: true });
  const clearAll = () => setParams(filtersToParams({ ...filters, category: [], brand: [], min: null, max: null, search: '' }));

  const findCategory = (value: string) => categoryQuery.data?.find((row) => includesFacet([value], row.slug) || includesFacet([value], row.name));
  const categoryName = (value: string) => {
    const row = findCategory(value);
    return row ? categoryDisplayName(row.slug, productCategoryLabel(row.name) || row.name) : value;
  };
  const brandName = (slug: string) => catalog.data?.find((product) => includesFacet([slug], product.brands?.slug ?? ''))?.brands?.name ?? slug;

  // One category or one brand alone makes a proper landing title.
  const single = filters.category.length === 1 ? findCategory(filters.category[0]) : undefined;
  const parent = single?.parent_id ? categoryQuery.data?.find((row) => row.id === single.parent_id && productCategoryLabel(row.name)) : undefined;
  const heading = filters.search
    ? `Results for “${filters.search}”`
    : filters.category.length === 1
      ? categoryName(filters.category[0])
      : !filters.category.length && filters.brand.length === 1
        ? brandName(filters.brand[0])
        : 'All products';
  const subcategories = single ? view.categories.filter((row) => row.parent_id === single.id) : [];

  const chips = [
    ...(filters.search ? [{ key: 'search', label: `“${filters.search}”`, remove: () => update({ search: '' }) }] : []),
    ...filters.category.map((value) => ({ key: `c-${value}`, label: categoryName(value), remove: () => update({ category: filters.category.filter((item) => item !== value) }) })),
    ...filters.brand.map((value) => ({ key: `b-${value}`, label: brandName(value), remove: () => update({ brand: filters.brand.filter((item) => item !== value) }) })),
    ...(filters.min !== null || filters.max !== null
      ? [{
        key: 'price',
        label: filters.max === null ? `₹${formatRupees(filters.min ?? 0)} and up` : filters.min === null ? `Up to ₹${formatRupees(filters.max)}` : `₹${formatRupees(filters.min)} to ₹${formatRupees(filters.max)}`,
        remove: () => update({ min: null, max: null }),
      }]
      : []),
  ];
  const filterPanel = <ShopFilters filters={filters} onChange={update} categories={view.categories} brands={view.brands} />;
  const countLabel = `${total.toLocaleString('en-IN')} ${total === 1 ? 'product' : 'products'}`;

  return (
    <PageShell title={heading}>
      <div className="wrap pb-16 pt-5 sm:pt-7">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-600">
          <ol className="flex flex-wrap items-center gap-x-2">
            <li><Link to="/" className="hover:text-gray-900 hover:underline">Home</Link></li>
            <li className="flex gap-2 before:content-['/']">{chips.length ? <Link to="/shop" className="hover:text-gray-900 hover:underline">Shop</Link> : 'Shop'}</li>
            {parent && <li className="flex gap-2 before:content-['/']"><Link to={categoryShopUrl(parent.slug)} className="hover:text-gray-900 hover:underline">{categoryName(parent.slug)}</Link></li>}
          </ol>
        </nav>

        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <h1 className="title text-[2rem] [overflow-wrap:anywhere] sm:text-[2.75rem]">{heading}</h1>
          <div className="flex w-full items-center gap-2.5 sm:w-auto sm:gap-4">
            <p className="hidden shrink-0 text-gray-600 lg:block" aria-live="polite">{loading || failed ? '' : countLabel}</p>
            <Sheet>
              <SheetTrigger className="btn btn-line flex-1 px-3 sm:flex-none lg:hidden">
                <SlidersHorizontal className="h-4 w-4" />Filters
                {chips.length > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1 text-xs font-bold">{chips.length}</span>}
              </SheetTrigger>
              <SheetContent side="left" className="data-[state=closed]:duration-200 data-[state=open]:duration-300 ease-drawer flex w-[min(24rem,92vw)] max-w-none flex-col gap-0 p-0">
                <SheetHeader className="border-b border-gray-200 px-5 py-4 text-left">
                  <SheetTitle className="title text-xl">Filters</SheetTitle>
                  <SheetDescription className="sr-only">Narrow the products by category, brand and price</SheetDescription>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto overscroll-contain p-5">{filterPanel}</div>
                <div className="flex gap-2 border-t border-gray-200 p-4">
                  {chips.length > 0 && <button type="button" onClick={clearAll} className="btn btn-line px-4">Clear</button>}
                  <SheetClose className="btn btn-ink flex-1">Show {countLabel}</SheetClose>
                </div>
              </SheetContent>
            </Sheet>
            <label className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
              <span className="sr-only">Sort products</span>
              <select value={filters.sort} onChange={(event) => update({ sort: event.target.value as SortKey })} className="field min-w-0 cursor-pointer border-gray-300 font-medium">
                {Object.entries(SORT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
        </div>

        {subcategories.length > 1 && (
          <ul aria-label={`Types of ${heading}`} className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {subcategories.map((row) => (
              <li key={row.id} className="shrink-0">
                <Link to={`/shop?${filtersToParams({ ...filters, category: [row.slug] })}`} className="flex min-h-10 items-center rounded-md bg-gray-100 px-3.5 font-medium transition-colors duration-150 hover:bg-gray-200">{row.name}</Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-7 grid gap-x-10 lg:grid-cols-[15.5rem_minmax(0,1fr)] xl:gap-x-14">
          <aside aria-label="Filters" className="hidden lg:block">
            <div className="thin-scrollbar sticky top-[9rem] -ml-1 max-h-[calc(100vh-10rem)] overflow-y-auto overscroll-contain pb-6 pl-1 pr-3">
              {loading
                ? Array.from({ length: 9 }, (_, index) => <div key={index} className="shimmer mb-3 h-6" />)
                : filterPanel}
            </div>
          </aside>

          <section aria-label="Products" className="min-w-0">
            {chips.length > 0 && (
              <ul className="mb-6 flex flex-wrap items-center gap-2" aria-label="Active filters">
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <button type="button" onClick={chip.remove} aria-label={`Remove filter ${chip.label}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-gray-300 px-3 text-[0.9375rem] hover:border-gray-900">
                      {chip.label}<X aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
                {chips.length > 1 && <li><button type="button" onClick={clearAll} className="link min-h-9 px-1 text-[0.9375rem]">Clear all</button></li>}
              </ul>
            )}

            {failed ? (
              <div className="py-14">
                <h2 className="title text-2xl">The products didn’t load</h2>
                <p className="mt-2 text-gray-700">Check your connection, then try again.</p>
                <button type="button" onClick={() => { void catalog.refetch(); void categoryQuery.refetch(); }} className="btn btn-ink mt-5">Try again</button>
              </div>
            ) : !loading && total === 0 ? (
              <div className="py-14">
                <h2 className="title text-2xl">No products match this</h2>
                <p className="mt-2 max-w-md text-gray-700">Remove a filter or try another word. If you need something we don’t list, ask us and we’ll check with our suppliers.</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="button" onClick={clearAll} className="btn btn-ink">Clear filters</button>
                  <a href={whatsappLink(`Hi Katta Interiors, do you have this? ${filters.search}`.trim())} target="_blank" rel="noopener noreferrer" className="btn btn-line"><WhatsAppIcon />Ask on WhatsApp</a>
                </div>
              </div>
            ) : (
              <>
                <ProductGrid products={loading ? undefined : view.results.slice(0, visible)} placeholders={12} eagerCount={4} className={cn('xl:grid-cols-4')} />
                {!loading && total > visible && (
                  <div className="mt-12 flex flex-col items-center gap-3">
                    <p className="text-gray-600">Showing {visible} of {countLabel}</p>
                    <button type="button" onClick={() => setVisible((count) => count + PAGE_SIZE)} className="btn btn-line px-8">Show more</button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </PageShell>
  );
};

export default Shop;
