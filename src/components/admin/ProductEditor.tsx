import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { saveProduct, type AdminBrand, type AdminCategory, type AdminProduct } from '@/api/admin';
import ProductImage from '@/components/product/ProductImage';
import { Switch } from '@/components/ui/switch';
import { categoriesForBrand, categoryLabel } from '@/lib/adminCatalog';
import { ensureBrandPrefix, stripKnownBrandPrefix } from '@/lib/catalog';
import { getErrorMessage } from '@/lib/errors';
import { formatRupees } from '@/lib/money';
import { buildPolicyPayload } from '@/lib/policies';
import { getSavedVariantImage } from '@/lib/productImages';
import { mergeSpecsForSave, splitSpecsForEditing, validateSpecRows, type SpecRow } from '@/lib/specs';
import { cn } from '@/lib/utils';
import ImageUploadButton from './ImageUploadButton';
import ProductPolicyFields from './ProductPolicyFields';
import { Drawer, FormField, useConfirm } from './ui';
import { usePatchProduct, useRefreshAdmin } from './useAdminData';

type EditorVariant = { _editorKey: string; label?: string; price?: number | string; image?: string; is_default?: boolean; type?: string; [key: string]: unknown };

const MAX_IMAGES = 50;
const newKey = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const toNumber = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? Number.NaN : Number(value));
const VARIANT_TYPES = [
  { value: 'size', label: 'Size', placeholder: '1/2 inch' },
  { value: 'color', label: 'Colour', placeholder: 'Matte black' },
  { value: 'finish', label: 'Finish', placeholder: 'Brushed brass' },
  { value: 'option', label: 'Other option', placeholder: 'Pack of 10' },
];

const startState = (product: AdminProduct | null, brands: AdminBrand[]) => {
  const saved = (Array.isArray(product?.variants) ? product.variants : []) as unknown[];
  const variants = saved
    .filter((variant): variant is Record<string, unknown> => Boolean(variant) && typeof variant === 'object' && !Array.isArray(variant))
    .map((variant) => ({ ...variant, _editorKey: newKey(), price: (variant.price ?? '') as number | string }) as EditorVariant);
  const gallery = Array.isArray(product?.images) && product.images.length ? product.images : product?.image_url ? [product.image_url] : [];
  // Older rows can keep option photos outside the gallery; show them so they are kept or removed on purpose.
  const optionImages = variants.map((variant) => variant.image).filter((image): image is string => typeof image === 'string' && Boolean(image));
  const type = String(variants.find((variant) => typeof variant.type === 'string')?.type ?? (product ? 'option' : 'size')).toLowerCase();
  const { editable, preserved } = splitSpecsForEditing(product?.specs, newKey);
  return {
    name: product ? stripKnownBrandPrefix(product.name, brands) : '',
    brandId: product?.brand_id ?? '',
    categoryId: product?.category_id ?? '',
    price: product?.price == null ? '' : String(product.price),
    stock: product ? String(product.stock ?? 0) : '100',
    live: product ? product.is_active !== false : true,
    description: product?.description ?? '',
    images: [...new Set([...gallery, ...optionImages])],
    variants,
    variantType: type === 'colour' ? 'color' : VARIANT_TYPES.some((option) => option.value === type) ? type : 'option',
    specs: editable as SpecRow[],
    preservedSpecs: preserved as Record<string, unknown>,
    returnPolicy: product?.return_policy ?? '',
    replacementPolicy: product?.replacement_policy ?? '',
  };
};

interface ProductEditorProps {
  /** null adds a new product. */
  product: AdminProduct | null;
  products: AdminProduct[];
  brands: AdminBrand[];
  categories: AdminCategory[];
  onClose: () => void;
}

const Group = ({ title, note, action, children }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="border-t border-gray-200 py-6 first:border-t-0 first:pt-0">
    <div className="mb-4 flex items-start justify-between gap-4">
      <div><h3 className="title text-lg">{title}</h3>{note && <p className="mt-1 text-gray-600">{note}</p>}</div>
      {action}
    </div>
    {children}
  </section>
);

const ProductEditor = ({ product, products, brands, categories, onClose }: ProductEditorProps) => {
  const [form, setForm] = useState(() => startState(product, brands));
  const initial = useRef(JSON.stringify(form));
  const [allCategories, setAllCategories] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const refresh = useRefreshAdmin();
  const patchProduct = usePatchProduct();
  const confirm = useConfirm();

  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const brand = brands.find((row) => row.id === form.brandId);
  const options = useMemo(
    () => [...(form.brandId && !allCategories ? categoriesForBrand(categories, products, form.brandId) : categories)].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b))),
    [form.brandId, allCategories, categories, products],
  );
  const type = VARIANT_TYPES.find((option) => option.value === form.variantType)!;
  const hasVariants = form.variants.length > 0;
  const optionPrices = form.variants.map((variant) => toNumber(variant.price)).filter((price) => price > 0);

  const setVariant = (key: string, patch: Partial<EditorVariant>) => set({ variants: form.variants.map((variant) => (variant._editorKey === key ? { ...variant, ...patch } : variant)) });
  const addVariant = () => set({
    variants: [
      ...form.variants,
      // Turning a single product into options starts from the price already typed.
      { _editorKey: newKey(), label: '', price: hasVariants ? '' : form.price, type: form.variantType, is_default: !hasVariants },
    ],
  });
  const removeVariant = (key: string) => {
    const removed = form.variants.find((variant) => variant._editorKey === key);
    const next = form.variants.filter((variant) => variant._editorKey !== key);
    if (removed?.is_default && next.length) next[0] = { ...next[0], is_default: true };
    set({ variants: next });
  };
  const removeImage = (image: string) => set({
    images: form.images.filter((item) => item !== image),
    variants: form.variants.map((variant) => (variant.image === image ? { ...variant, image: undefined } : variant)),
  });

  const close = async () => {
    if (JSON.stringify(form) !== initial.current && !(await confirm({ title: 'Discard your changes?', text: 'What you typed for this product has not been saved.', action: 'Discard' }))) return;
    onClose();
  };

  /** The first problem, or the row to save. */
  const prepare = (): { problem: string } | { values: Record<string, unknown> } => {
    if (!form.name.trim()) return { problem: 'Enter a product name.' };
    if (!brand) return { problem: 'Choose a brand.' };
    if (!options.some((category) => category.id === form.categoryId)) return { problem: 'Choose a category.' };
    const labels = form.variants.map((variant) => String(variant.label ?? '').trim());
    const prices = form.variants.map((variant) => toNumber(variant.price));
    if (form.variants.length === 1) return { problem: 'Add a second option, or remove the only one to sell this as a single product.' };
    if (labels.some((label) => !label)) return { problem: `Every option needs a name, such as ${type.placeholder}.` };
    if (new Set(labels.map((label) => label.toLocaleLowerCase())).size !== labels.length) return { problem: 'Two options have the same name.' };
    if (prices.some((price) => !Number.isFinite(price) || price <= 0)) return { problem: 'Every option needs a price above zero.' };
    const single = toNumber(form.price);
    if (!hasVariants && (!Number.isFinite(single) || single <= 0)) return { problem: 'Enter a price above zero.' };
    const stock = toNumber(form.stock);
    if (!Number.isInteger(stock) || stock < 0) return { problem: 'Stock must be a whole number, zero or more.' };
    const specProblem = validateSpecRows(form.specs, Object.keys(form.preservedSpecs));
    if (specProblem) return { problem: specProblem };

    const chosen = Math.max(0, form.variants.findIndex((variant) => variant.is_default));
    const variants = form.variants.map(({ _editorKey: _ignored, ...variant }, index) => ({
      ...variant,
      label: labels[index],
      price: prices[index],
      type: form.variantType,
      image: getSavedVariantImage(variant.image, form.images),
      is_default: index === chosen,
    }));
    return {
      values: {
        name: ensureBrandPrefix(stripKnownBrandPrefix(form.name, brands), brand.name),
        brand_id: brand.id,
        category_id: form.categoryId,
        price: hasVariants ? Math.min(...prices) : single,
        description: form.description,
        stock,
        is_active: form.live,
        images: form.images,
        image_url: form.images[0] ?? null,
        variants,
        specs: mergeSpecsForSave(form.specs, form.preservedSpecs),
        ...buildPolicyPayload({ returnPolicy: form.returnPolicy, replacementPolicy: form.replacementPolicy }, product),
      },
    };
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || uploading) return;
    const result = prepare();
    if ('problem' in result) { toast.error(result.problem); return; }
    setSaving(true);
    try {
      await saveProduct(product?.id ?? null, result.values);
      if (product) {
        const category = categories.find((row) => row.id === form.categoryId);
        patchProduct(product.id, { ...result.values, categories: category ? { name: category.name } : null });
      } else await refresh();
      toast.success(product ? 'Product saved' : 'Product added');
      onClose();
    } catch (error) {
      toast.error(`The product was not saved: ${getErrorMessage(error)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open wide onClose={close} title={product ? 'Edit product' : 'Add product'} description="Product details, options, photos and policies">
      <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7">
          <Group title="Basics">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Product name" htmlFor="p-name" className="sm:col-span-2" hint={brand && form.name.trim() ? <>Customers see: <strong className="text-gray-900">{ensureBrandPrefix(stripKnownBrandPrefix(form.name, brands), brand.name)}</strong></> : 'Leave the brand out; it is added for you.'}>
                <input id="p-name" value={form.name} onChange={(event) => set({ name: event.target.value })} className="field" />
              </FormField>
              <FormField label="Brand" htmlFor="p-brand">
                <select id="p-brand" value={form.brandId} onChange={(event) => {
                  const brandId = event.target.value;
                  const keeps = categoriesForBrand(categories, products, brandId).some((category) => category.id === form.categoryId);
                  setAllCategories(false);
                  set({ brandId, categoryId: keeps ? form.categoryId : '' });
                }} className="field">
                  <option value="">Choose a brand</option>
                  {brands.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                </select>
              </FormField>
              <FormField label="Category" htmlFor="p-category" hint={form.brandId && (
                <button type="button" onClick={() => setAllCategories((value) => !value)} className="underline underline-offset-2">{allCategories ? 'Show only this brand’s categories' : 'Not listed? Show every category'}</button>
              )}>
                <select id="p-category" value={form.categoryId} onChange={(event) => set({ categoryId: event.target.value })} className="field">
                  <option value="">Choose a category</option>
                  {options.map((category) => <option key={category.id} value={category.id}>{categoryLabel(category)}</option>)}
                </select>
              </FormField>
              <FormField label="Stock" htmlFor="p-stock"><input id="p-stock" inputMode="numeric" value={form.stock} onChange={(event) => set({ stock: event.target.value.replace(/\D/g, '') })} className="field" /></FormField>
              <div className="flex items-center justify-between gap-4 sm:pt-7">
                <label htmlFor="p-live" className="leading-snug"><span className="block font-medium">Show in the shop</span><span className="text-gray-600">{form.live ? 'Customers can buy it' : 'Hidden draft'}</span></label>
                <Switch id="p-live" checked={form.live} onCheckedChange={(live) => set({ live })} />
              </div>
              <FormField label="Description" htmlFor="p-description" className="sm:col-span-2"><textarea id="p-description" rows={5} value={form.description} onChange={(event) => set({ description: event.target.value })} className="field resize-y" /></FormField>
            </div>
          </Group>

          <Group title="Price" note={hasVariants ? undefined : 'Sold in sizes, colours or finishes? Add options and give each its own price.'} action={<button type="button" onClick={addVariant} className="btn btn-line shrink-0 px-4"><Plus className="h-4 w-4" />Add option</button>}>
            {hasVariants ? (
              <>
                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                  <FormField label="These options are a" htmlFor="p-type" className="w-48"><select id="p-type" value={form.variantType} onChange={(event) => set({ variantType: event.target.value })} className="field">{VARIANT_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></FormField>
                  <p className="pb-2.5 text-gray-600">{optionPrices.length ? `The shop shows “From ₹${formatRupees(Math.min(...optionPrices))}”` : ''}</p>
                </div>
                <ul className="space-y-2">
                  {form.variants.map((variant, index) => (
                    <li key={variant._editorKey} className={cn('grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-end gap-2.5 rounded-md border border-gray-200 p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,1.6fr)_auto_2.75rem]', variant.is_default && 'border-gray-900')}>
                      <label className="text-sm">{type.label}<input value={String(variant.label ?? '')} placeholder={type.placeholder} onChange={(event) => setVariant(variant._editorKey, { label: event.target.value })} className="field mt-1" /></label>
                      <label className="text-sm">Price ₹<input inputMode="decimal" value={String(variant.price ?? '')} onChange={(event) => setVariant(variant._editorKey, { price: event.target.value })} className="field mt-1" /></label>
                      <button type="button" onClick={() => removeVariant(variant._editorKey)} aria-label={`Remove option ${variant.label || index + 1}`} className="flex h-11 w-11 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-destructive sm:order-last"><Trash2 className="h-4 w-4" /></button>
                      <label className="text-sm">Photo<select value={variant.image ?? ''} onChange={(event) => setVariant(variant._editorKey, { image: event.target.value || undefined })} className="field mt-1"><option value="">Main photo</option>{form.images.map((image, position) => <option key={image} value={image}>Photo {position + 1}</option>)}</select></label>
                      <label className="flex h-11 items-center gap-2 whitespace-nowrap"><input type="radio" name="default-option" checked={Boolean(variant.is_default)} onChange={() => set({ variants: form.variants.map((row) => ({ ...row, is_default: row._editorKey === variant._editorKey })) })} className="h-4 w-4 accent-gray-900" />Shown first</label>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <FormField label="Price ₹, GST included" htmlFor="p-price" className="max-w-xs"><input id="p-price" inputMode="decimal" value={form.price} onChange={(event) => set({ price: event.target.value })} className="field" /></FormField>
            )}
          </Group>

          <Group title="Photos" note="The first photo is the main one." action={<ImageUploadButton folder="products" multiple limit={MAX_IMAGES - form.images.length} label="Upload" onBusyChange={setUploading} onUploaded={(urls) => setForm((current) => ({ ...current, images: [...current.images, ...urls] }))} />}>
            {form.images.length ? (
              <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {form.images.map((image, index) => (
                  <li key={image} className="overflow-hidden rounded-md border border-gray-200">
                    <div className="aspect-square bg-tile p-2"><ProductImage src={image} alt={`Photo ${index + 1}`} /></div>
                    <div className="flex h-10 items-center justify-between border-t border-gray-200 text-sm">
                      {index === 0 ? <span className="px-2.5 font-semibold">Main</span> : <button type="button" onClick={() => set({ images: [image, ...form.images.filter((item) => item !== image)] })} className="flex h-full items-center gap-1 px-2.5 hover:underline"><ArrowLeft className="h-3.5 w-3.5" />Main</button>}
                      <button type="button" onClick={() => removeImage(image)} aria-label={`Remove photo ${index + 1}`} className="flex h-10 w-10 items-center justify-center text-gray-600 hover:text-destructive"><X className="h-4 w-4" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="rounded-md bg-gray-100 px-4 py-6 text-gray-700">No photos yet. Products without one get a placeholder.</p>}
          </Group>

          <Group title="Specifications" note="Left empty, the page lists the brand, category and sizes by itself." action={<button type="button" onClick={() => set({ specs: [...form.specs, { _key: newKey(), label: '', value: '' }] })} className="btn btn-line shrink-0 px-4"><Plus className="h-4 w-4" />Add row</button>}>
            <ul className="space-y-2">
              {form.specs.map((row, index) => {
                const change = (patch: Partial<SpecRow>) => set({ specs: form.specs.map((item) => (item._key === row._key ? { ...item, ...patch } : item)) });
                return (
                  <li key={row._key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2.75rem] gap-2">
                    <input aria-label={`Specification ${index + 1} name`} placeholder="Material" value={row.label} onChange={(event) => change({ label: event.target.value })} className="field" />
                    <input aria-label={`Specification ${index + 1} value`} placeholder="Stainless steel" value={row.value} onChange={(event) => change({ value: event.target.value })} className="field" />
                    <button type="button" aria-label={`Remove specification ${index + 1}`} onClick={() => set({ specs: form.specs.filter((item) => item._key !== row._key) })} className="flex h-11 w-11 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                  </li>
                );
              })}
            </ul>
          </Group>

          <Group title="Returns and replacement" note="Only for products that differ from the shop’s normal policy.">
            <ProductPolicyFields returnPolicy={form.returnPolicy} replacementPolicy={form.replacementPolicy} onReturnPolicyChange={(returnPolicy) => set({ returnPolicy })} onReplacementPolicyChange={(replacementPolicy) => set({ replacementPolicy })} />
          </Group>
        </div>
        <div className="flex gap-2.5 border-t border-gray-200 px-5 py-4 sm:justify-end sm:px-7">
          <button type="button" onClick={close} className="btn btn-line">Cancel</button>
          <button type="submit" disabled={saving || uploading} className="btn btn-signal flex-1 px-8 sm:flex-none">{saving ? 'Saving…' : uploading ? 'Uploading photos…' : product ? 'Save changes' : 'Add product'}</button>
        </div>
      </form>
    </Drawer>
  );
};

export default ProductEditor;
