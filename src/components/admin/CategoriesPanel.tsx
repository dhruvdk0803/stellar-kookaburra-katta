import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { deleteCategory, saveCategory, type AdminCategory } from '@/api/admin';
import ProductImage from '@/components/product/ProductImage';
import { isWithinCategory, normalizeSlug, suggestSlug } from '@/lib/adminCatalog';
import { countProductsPerCategory } from '@/lib/categories';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import ImageUploadButton from './ImageUploadButton';
import { Drawer, FormField, LoadState, PanelHeading, useConfirm } from './ui';
import { useAdminCategories, useAdminProducts, useRefreshAdmin } from './useAdminData';

const CategoryForm = ({ category, categories, onClose }: { category: AdminCategory | null; categories: AdminCategory[]; onClose: () => void }) => {
  const refresh = useRefreshAdmin();
  const [name, setName] = useState(category?.name ?? '');
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(category));
  const [parentId, setParentId] = useState(category?.parent_id ?? '');
  const [image, setImage] = useState(category?.image_url ?? '');
  const [order, setOrder] = useState(String(category?.display_order ?? 0));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const byId = useMemo(() => new Map(categories.map((row) => [row.id, row])), [categories]);
  // A category can't sit under itself or anything below it.
  const parents = categories.filter((row) => !category || !isWithinCategory(row.id, category.id, byId)).sort((a, b) => a.name.localeCompare(b.name));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const values = { name: name.trim(), slug: normalizeSlug(slug), parent_id: parentId || null, image_url: image.trim() || null, display_order: parseInt(order, 10) || 0 };
    if (!values.name || !values.slug) { toast.error('Enter a name and a web address.'); return; }
    setSaving(true);
    try {
      await saveCategory(category?.id ?? null, values);
      toast.success(category ? 'Category saved' : 'Category added');
      await refresh();
      onClose();
    } catch (error) {
      toast.error(`The category was not saved: ${getErrorMessage(error)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open onClose={onClose} title={category ? 'Edit category' : 'Add category'} description="Name, address, parent and photo">
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-6 sm:px-7">
          <FormField label="Name" htmlFor="c-name"><input id="c-name" required value={name} onChange={(event) => { setName(event.target.value); if (!slugTouched) setSlug(suggestSlug(event.target.value)); }} className="field" /></FormField>
          <FormField label="Web address" htmlFor="c-slug" hint={category ? 'Changing this breaks links people have already saved.' : `/shop?category=${slug || '…'}`}><input id="c-slug" required value={slug} onChange={(event) => { setSlug(event.target.value); setSlugTouched(true); }} className="field" /></FormField>
          <FormField label="Sits under" htmlFor="c-parent"><select id="c-parent" value={parentId} onChange={(event) => setParentId(event.target.value)} className="field"><option value="">Nothing, it’s a main category</option>{parents.map((row) => <option key={row.id} value={row.id}>{row.parent?.name ? `${row.parent.name} / ` : ''}{row.name}</option>)}</select></FormField>
          <FormField label="Position" htmlFor="c-order" hint="Lower numbers come first."><input id="c-order" type="number" value={order} onChange={(event) => setOrder(event.target.value)} className="field" /></FormField>
          <FormField label="Photo" htmlFor="c-image" hint="Empty: a product photo is used.">
            <div className="flex items-center gap-3">
              {image && <span className="h-20 w-20 shrink-0 rounded-md bg-tile p-2"><ProductImage src={image} /></span>}
              <ImageUploadButton folder="categories" label={image ? 'Replace' : 'Upload'} onBusyChange={setUploading} onUploaded={([url]) => setImage(url)} />
              {image && <button type="button" onClick={() => setImage('')} className="link">Remove</button>}
            </div>
            <input id="c-image" value={image} onChange={(event) => setImage(event.target.value)} placeholder="or paste an image link" className="field mt-3" />
          </FormField>
        </div>
        <div className="flex gap-2.5 border-t border-gray-200 px-5 py-4 sm:px-7"><button type="button" onClick={onClose} className="btn btn-line">Cancel</button><button type="submit" disabled={saving || uploading} className="btn btn-signal flex-1">{saving ? 'Saving…' : 'Save category'}</button></div>
      </form>
    </Drawer>
  );
};

const CategoriesPanel = () => {
  const { data: categories, isPending, isError, refetch } = useAdminCategories();
  const { data: products } = useAdminProducts();
  const refresh = useRefreshAdmin();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const counts = useMemo(() => countProductsPerCategory(categories ?? [], (products ?? []).map((product) => product.category_id)), [categories, products]);

  // Parents followed by their children, so the list reads like the shop menu.
  const rows = useMemo(() => {
    const all = categories ?? [];
    const known = new Set(all.map((row) => row.id));
    const sorted = [...all].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || a.name.localeCompare(b.name));
    const walk = (parent: string | null, depth: number): { row: AdminCategory; depth: number }[] =>
      depth > 10 ? [] : sorted.filter((row) => (row.parent_id && known.has(row.parent_id) ? row.parent_id : null) === parent).flatMap((row) => [{ row, depth }, ...walk(row.id, depth + 1)]);
    return walk(null, 0);
  }, [categories]);

  const remove = async (category: AdminCategory) => {
    const count = counts.get(category.id) ?? 0;
    if (!(await confirm({ title: `Delete ${category.name}?`, text: count ? `${count} products sit in or under it. They would be left without this category until you move them.` : 'It has no products. This can’t be undone.', action: 'Delete category' }))) return;
    try {
      await deleteCategory(category.id);
      await refresh();
      toast.success('Category deleted');
    } catch (error) {
      toast.error(`The category was not deleted: ${getErrorMessage(error)}`);
    }
  };

  return (
    <>
      <PanelHeading title="Categories" note={categories ? `${categories.length} in total. Empty ones are hidden from customers.` : undefined}><button type="button" onClick={() => setEditing('new')} disabled={!categories} className="btn btn-signal px-4"><Plus className="h-4 w-4" />Add category</button></PanelHeading>
      <LoadState what="categories" pending={isPending} error={isError && !categories} retry={() => refetch()} />
      {categories && (
        <ul className="divide-y divide-gray-100 rounded-md border border-gray-200 bg-white">
          {rows.map(({ row, depth }) => (
            <li key={row.id} className="flex min-h-14 items-center gap-3 py-1.5 pr-2 hover:bg-gray-50" style={{ paddingLeft: `${1 + depth * 1.75}rem` }}>
              <span className={cn('min-w-0 flex-1 truncate', depth === 0 ? 'text-lg font-semibold' : 'text-gray-700')}>{row.name}</span>
              <span className="hidden truncate text-gray-500 md:block">{row.slug}</span>
              <span className={cn('w-28 shrink-0 text-right', (counts.get(row.id) ?? 0) === 0 && 'text-gray-500')}>{products ? (counts.get(row.id) || 'Empty') : ''}{products && counts.get(row.id) ? ' products' : ''}</span>
              <button type="button" onClick={() => setEditing(row)} aria-label={`Edit ${row.name}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900"><Pencil className="h-4 w-4" /></button>
              <button type="button" onClick={() => remove(row)} aria-label={`Delete ${row.name}`} className="-ml-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {editing && categories && <CategoryForm key={editing === 'new' ? 'new' : editing.id} category={editing === 'new' ? null : editing} categories={categories} onClose={() => setEditing(null)} />}
    </>
  );
};

export default CategoriesPanel;
