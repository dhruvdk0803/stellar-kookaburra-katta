import { useMemo, useState } from 'react';
import { ExternalLink, FileSpreadsheet, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { deleteProduct, setProductLive, type AdminProduct } from '@/api/admin';
import ProductImage from '@/components/product/ProductImage';
import { Switch } from '@/components/ui/switch';
import { categoriesForBrand, categoryLabel, isWithinCategory } from '@/lib/adminCatalog';
import { getErrorMessage } from '@/lib/errors';
import { useHistoryState } from '@/hooks/useHistoryState';
import { cardPrice } from '@/lib/homeCatalog';
import { formatRupees } from '@/lib/money';
import { formatProductCounts, getProductCounts } from '@/lib/productCounts';
import { getProductPrimaryImage } from '@/lib/productImages';
import { matchesSearch } from '@/lib/search';
import { cn } from '@/lib/utils';
import ProductEditor from './ProductEditor';
import { LoadState, Pager, PanelHeading, useConfirm } from './ui';
import { useAdminBrands, useAdminCategories, useAdminProducts, usePatchProduct } from './useAdminData';

const PAGE_SIZE = 40;

interface ProductsPanelProps { initialStock?: string; initialEdit?: string; onImport: () => void }

const ProductsPanel = ({ initialStock = '', initialEdit = '', onImport }: ProductsPanelProps) => {
  const productQuery = useAdminProducts();
  const { data: brands = [] } = useAdminBrands();
  const { data: categories = [] } = useAdminCategories();
  const patchProduct = usePatchProduct();
  const confirm = useConfirm();
  const products = useMemo(() => productQuery.data ?? [], [productQuery.data]);

  const [query, setQuery] = useHistoryState('query', '');
  const [brandId, setBrandId] = useHistoryState('brand', '');
  const [categoryId, setCategoryId] = useHistoryState('category', '');
  const [status, setStatus] = useHistoryState('status', '');
  const [stock, setStock] = useHistoryState('stock', initialStock);
  const [page, setPage] = useHistoryState('page', 0);
  // An id opens that product, 'new' opens an empty form.
  const [editing, setEditing] = useState(initialEdit);
  const [busy, setBusy] = useState<string | null>(null);

  const categoryOptions = useMemo(
    () => [...(brandId ? categoriesForBrand(categories, products, brandId) : categories)].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b))),
    [categories, products, brandId],
  );
  const shown = useMemo(() => {
    const byId = new Map(categories.map((category) => [category.id, category]));
    return products.filter((product) =>
      (!brandId || product.brand_id === brandId) &&
      (!categoryId || isWithinCategory(product.category_id, categoryId, byId)) &&
      (!status || (product.is_active !== false) === (status === 'live')) &&
      (!stock || (stock === 'low' ? Number(product.stock) <= 10 : Number(product.stock) <= 0)) &&
      matchesSearch(product.name, query));
  }, [products, categories, brandId, categoryId, status, stock, query]);
  const pages = Math.ceil(shown.length / PAGE_SIZE);
  const current = Math.min(page, Math.max(0, pages - 1));
  const filtered = Boolean(query || brandId || categoryId || status || stock);
  const choose = (set: (value: string) => void) => (event: React.ChangeEvent<HTMLSelectElement>) => { set(event.target.value); setPage(0); };
  const editingProduct = products.find((product) => product.id === editing) ?? null;

  const toggleLive = async (product: AdminProduct, live: boolean) => {
    setBusy(product.id);
    try {
      await setProductLive(product.id, live);
      patchProduct(product.id, { is_active: live });
      toast.success(live ? `${product.name} is live` : `${product.name} is hidden`);
    } catch (error) {
      toast.error(`Nothing was changed: ${getErrorMessage(error)}`);
    } finally {
      setBusy(null);
    }
  };
  const remove = async (product: AdminProduct) => {
    if (!(await confirm({ title: 'Delete this product?', text: `${product.name} will be deleted for good. To take it off sale but keep it, switch it off instead.`, action: 'Delete product' }))) return;
    setBusy(product.id);
    try {
      await deleteProduct(product.id);
      patchProduct(product.id, null);
      toast.success('Product deleted');
    } catch (error) {
      toast.error(`The product was not deleted: ${getErrorMessage(error)}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PanelHeading title="Products" note={productQuery.data ? formatProductCounts(getProductCounts(products, shown)).replace(/ · /g, ', ') : undefined}>
        <button type="button" onClick={onImport} className="btn btn-line px-4"><FileSpreadsheet className="h-4 w-4" />Import CSV</button>
        <button type="button" onClick={() => setEditing('new')} disabled={!productQuery.data} className="btn btn-signal px-4"><Plus className="h-4 w-4" />Add product</button>
      </PanelHeading>

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
        <label className="relative col-span-2 lg:col-span-1"><span className="sr-only">Search products</span><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Search products" className="field pl-9" /></label>
        <select aria-label="Brand" value={brandId} onChange={(event) => { setCategoryId(''); choose(setBrandId)(event); }} className="field"><option value="">All brands</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select>
        <select aria-label="Category" value={categoryId} onChange={choose(setCategoryId)} className="field"><option value="">All categories</option>{categoryOptions.map((category) => <option key={category.id} value={category.id}>{categoryLabel(category)}</option>)}</select>
        <select aria-label="Shop status" value={status} onChange={choose(setStatus)} className="field"><option value="">Live and draft</option><option value="live">Live only</option><option value="draft">Drafts only</option></select>
        <select aria-label="Stock" value={stock} onChange={choose(setStock)} className="field"><option value="">Any stock</option><option value="low">10 or fewer left</option><option value="out">Out of stock</option></select>
      </div>
      {filtered && <button type="button" onClick={() => { setQuery(''); setBrandId(''); setCategoryId(''); setStatus(''); setStock(''); setPage(0); }} className="link mb-4 min-h-9">Clear filters</button>}

      <LoadState what="products" pending={productQuery.isPending} error={productQuery.isError && !productQuery.data} retry={() => productQuery.refetch()} />
      {productQuery.data && (
        <>
          <div className="overflow-x-auto rounded-md border border-gray-200 bg-white">
            <table className="w-full min-w-[52rem] text-left">
              <thead><tr className="border-b border-gray-200 text-gray-600"><th className="px-4 py-3 font-medium">Product</th><th className="px-3 py-3 font-medium">Category</th><th className="px-3 py-3 text-right font-medium">Price</th><th className="px-3 py-3 text-right font-medium">Stock</th><th className="whitespace-nowrap px-3 py-3 font-medium">In shop</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((product) => {
                  const price = cardPrice(product);
                  const live = product.is_active !== false;
                  return (
                    <tr key={product.id} className={cn('hover:bg-gray-50', busy === product.id && 'opacity-50')}>
                      <td className="px-4 py-2">
                        <button type="button" onClick={() => setEditing(product.id)} className="flex items-center gap-3 text-left">
                          <span className="h-11 w-11 shrink-0 rounded bg-tile p-1"><ProductImage src={getProductPrimaryImage(product)} /></span>
                          <span className="line-clamp-2 font-medium leading-snug hover:underline">{product.name}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2 text-gray-700">{product.categories?.name ?? 'None'}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">{price ? `${price.from ? 'From ' : ''}₹${formatRupees(price.amount)}` : 'Not set'}</td>
                      <td className={cn('px-3 py-2 text-right', Number(product.stock) <= 10 && 'font-semibold text-destructive')}>{product.stock ?? 0}</td>
                      <td className="px-3 py-2"><Switch checked={live} disabled={busy === product.id} onCheckedChange={(next) => toggleLive(product, next)} aria-label={`Show ${product.name} in the shop`} /></td>
                      <td className="px-4 py-2">
                        <div className="flex justify-end">
                          {live && <a href={`/product/${product.id}`} target="_blank" rel="noopener noreferrer" aria-label={`Open ${product.name} in the shop`} className="flex h-10 w-10 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900"><ExternalLink className="h-4 w-4" /></a>}
                          <button type="button" onClick={() => setEditing(product.id)} aria-label={`Edit ${product.name}`} className="flex h-10 w-10 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900"><Pencil className="h-4 w-4" /></button>
                          <button type="button" onClick={() => remove(product)} aria-label={`Delete ${product.name}`} className="flex h-10 w-10 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!shown.length && <tr><td colSpan={6} className="px-4 py-10 text-gray-700">No products match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pager page={current} pages={pages} onPage={setPage} />
        </>
      )}
      {(editing === 'new' || editingProduct) && brands.length > 0 && categories.length > 0 && (
        <ProductEditor key={editing} product={editingProduct} products={products} brands={brands} categories={categories} onClose={() => setEditing('')} />
      )}
    </>
  );
};

export default ProductsPanel;
