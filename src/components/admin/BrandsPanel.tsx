import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { deleteBrandCatalog, saveBrand, type AdminBrand } from '@/api/admin';
import BrandLogo from '@/components/BrandLogo';
import { normalizeSlug, suggestSlug } from '@/lib/adminCatalog';
import { getErrorMessage } from '@/lib/errors';
import ImageUploadButton from './ImageUploadButton';
import { Drawer, FormField, LoadState, PanelHeading, useConfirm } from './ui';
import { useAdminBrands, useAdminProducts, useRefreshAdmin } from './useAdminData';

const BrandForm = ({ brand, onClose }: { brand: AdminBrand | null; onClose: () => void }) => {
  const refresh = useRefreshAdmin();
  const [name, setName] = useState(brand?.name ?? '');
  const [slug, setSlug] = useState(brand?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(brand));
  const [logo, setLogo] = useState(brand?.logo_url ?? '');
  const [order, setOrder] = useState(String(brand?.display_order ?? 0));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const values = { name: name.trim(), slug: normalizeSlug(slug), logo_url: logo.trim() || null, display_order: parseInt(order, 10) || 0 };
    if (!values.name || !values.slug) { toast.error('Enter a name and a web address.'); return; }
    setSaving(true);
    try {
      await saveBrand(brand?.id ?? null, values);
      toast.success(brand ? 'Brand saved' : 'Brand added');
      await refresh();
      onClose();
    } catch (error) {
      toast.error(`The brand was not saved: ${getErrorMessage(error)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open onClose={onClose} title={brand ? 'Edit brand' : 'Add brand'} description="Name, address and logo">
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-6 sm:px-7">
          <FormField label="Name" htmlFor="b-name" hint={brand ? 'Product names update with it.' : undefined}><input id="b-name" required value={name} onChange={(event) => { setName(event.target.value); if (!slugTouched) setSlug(suggestSlug(event.target.value)); }} className="field" /></FormField>
          <FormField label="Web address" htmlFor="b-slug" hint={brand ? 'Changing this breaks links people have already saved.' : `/shop?brand=${slug || '…'}`}><input id="b-slug" required value={slug} onChange={(event) => { setSlug(event.target.value); setSlugTouched(true); }} className="field" /></FormField>
          <FormField label="Position" htmlFor="b-order" hint="Lower numbers come first."><input id="b-order" type="number" value={order} onChange={(event) => setOrder(event.target.value)} className="field" /></FormField>
          <FormField label="Logo" htmlFor="b-logo" hint="Empty: the brand’s name is shown instead.">
            <div className="flex items-center gap-3">
              {logo.trim() && <span className="flex h-20 w-32 shrink-0 items-center justify-center rounded-md border border-gray-200 p-3"><BrandLogo name={name.trim() || 'Brand'} logoUrl={logo} className="max-h-full w-full" /></span>}
              <ImageUploadButton folder="brands" label={logo ? 'Replace' : 'Upload'} onBusyChange={setUploading} onUploaded={([url]) => setLogo(url)} />
              {logo && <button type="button" onClick={() => setLogo('')} className="link">Remove</button>}
            </div>
            <input id="b-logo" value={logo} onChange={(event) => setLogo(event.target.value)} placeholder="or paste an image link" className="field mt-3" />
          </FormField>
        </div>
        <div className="flex gap-2.5 border-t border-gray-200 px-5 py-4 sm:px-7"><button type="button" onClick={onClose} className="btn btn-line">Cancel</button><button type="submit" disabled={saving || uploading} className="btn btn-signal flex-1">{saving ? 'Saving…' : 'Save brand'}</button></div>
      </form>
    </Drawer>
  );
};

const BrandsPanel = () => {
  const { data: brands, isPending, isError, refetch } = useAdminBrands();
  const { data: products } = useAdminProducts();
  const refresh = useRefreshAdmin();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<AdminBrand | 'new' | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const countOf = (id: string) => (products ?? []).filter((product) => product.brand_id === id).length;

  const remove = async (brand: AdminBrand) => {
    const count = countOf(brand.id);
    if (!(await confirm({
      title: `Delete ${brand.name}?`,
      text: `This permanently deletes the brand and its ${count} ${count === 1 ? 'product' : 'products'}. Categories only this brand uses are removed too. Past orders and shared categories stay.`,
      action: count ? `Delete brand and ${count} ${count === 1 ? 'product' : 'products'}` : 'Delete brand',
    }))) return;
    setDeleting(brand.id);
    try {
      const result = await deleteBrandCatalog(brand.id);
      await refresh();
      toast.success(`${brand.name} deleted, with ${result.products ?? count} products and ${result.categories} categories`);
    } catch (error) {
      toast.error(`The brand was not deleted: ${getErrorMessage(error)}`);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <>
      <PanelHeading title="Brands" note={brands ? `${brands.length} brands` : undefined}><button type="button" onClick={() => setEditing('new')} disabled={!brands} className="btn btn-signal px-4"><Plus className="h-4 w-4" />Add brand</button></PanelHeading>
      <LoadState what="brands" pending={isPending} error={isError && !brands} retry={() => refetch()} />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {brands?.map((brand) => (
          <li key={brand.id} className="flex items-center gap-4 rounded-md border border-gray-200 bg-white p-4">
            <span className="flex h-14 w-24 shrink-0 items-center justify-center"><BrandLogo name={brand.name} logoUrl={brand.logo_url} fallback="initials" className="max-h-full w-full text-xl" /></span>
            <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-lg font-semibold">{brand.name}</span><span className="text-gray-600">{products ? `${countOf(brand.id)} products` : ''}{brand.is_active === false ? ', hidden' : ''}</span></span>
            <span className="-mr-2 flex">
              <button type="button" onClick={() => setEditing(brand)} aria-label={`Edit ${brand.name}`} className="flex h-10 w-10 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900"><Pencil className="h-4 w-4" /></button>
              <button type="button" onClick={() => remove(brand)} disabled={deleting === brand.id || !products} aria-label={`Delete ${brand.name}`} className="flex h-10 w-10 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-destructive disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>
            </span>
          </li>
        ))}
      </ul>
      {editing && <BrandForm key={editing === 'new' ? 'new' : editing.id} brand={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
};

export default BrandsPanel;
