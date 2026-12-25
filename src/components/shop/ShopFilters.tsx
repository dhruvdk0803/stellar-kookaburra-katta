import { useEffect, useId, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { categoryDisplayName } from '@/lib/homeCatalog';
import { includesFacet, toggleFacet, type ShopFilterState } from '@/lib/shopFilters';
import { cn } from '@/lib/utils';

interface FilterCategory { id: string; name: string; slug: string; parent_id?: string | null }

interface ShopFiltersProps {
  filters: ShopFilterState;
  onChange: (patch: Partial<ShopFilterState>) => void;
  categories: FilterCategory[];
  brands: { name: string; slug: string; count: number }[];
}

const CheckRow = ({ checked, onChange, children, count, strong }: { checked: boolean; onChange: () => void; children: React.ReactNode; count?: number; strong?: boolean }) => (
  <label className="flex min-h-9 cursor-pointer items-center gap-2.5 py-1 leading-snug">
    <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
    <span
      aria-hidden="true"
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border border-gray-400 bg-white text-transparent peer-checked:border-gray-900 peer-checked:bg-gray-900 peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gray-900"
    >
      <Check className="h-3.5 w-3.5" strokeWidth={3} />
    </span>
    <span className={cn('min-w-0 flex-1', strong ? 'font-medium' : 'text-gray-700')}>{children}</span>
    {count !== undefined && <span className="text-sm text-gray-500">{count}</span>}
  </label>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <fieldset className="border-t border-gray-200 py-5 first:border-t-0 first:pt-0">
    <legend className="float-left mb-2 w-full text-lg font-semibold">{title}</legend>
    <div className="clear-both">{children}</div>
  </fieldset>
);

/** A main category, with its subcategories tucked away until needed. */
const CategoryBranch = ({ root, all, filters, onChange }: { root: FilterCategory; all: FilterCategory[]; filters: ShopFilterState; onChange: ShopFiltersProps['onChange'] }) => {
  const descendants = (id: string, depth = 0): FilterCategory[] =>
    depth > 10 ? [] : all.filter((row) => row.parent_id === id).flatMap((row) => [row, ...descendants(row.id, depth + 1)]);
  const children = descendants(root.id);
  const isChecked = (row: FilterCategory) => includesFacet(filters.category, row.slug) || includesFacet(filters.category, row.name);
  const hasSelection = isChecked(root) || children.some(isChecked);
  const [open, setOpen] = useState(hasSelection);
  useEffect(() => { if (hasSelection) setOpen(true); }, [hasSelection]);
  const panelId = useId();

  const toggle = (row: FilterCategory) => onChange({
    category: isChecked(row)
      ? filters.category.filter((value) => !includesFacet([value], row.slug) && !includesFacet([value], row.name))
      : toggleFacet(filters.category, row.slug),
  });

  return (
    <div>
      <div className="flex items-center">
        <div className="min-w-0 flex-1"><CheckRow strong checked={isChecked(root)} onChange={() => toggle(root)}>{categoryDisplayName(root.slug, root.name)}</CheckRow></div>
        {children.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={`${open ? 'Hide' : 'Show'} types of ${root.name}`}
            onClick={() => setOpen((value) => !value)}
            className="-mr-2 flex h-9 w-9 items-center justify-center text-gray-600 hover:text-gray-900"
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform duration-200 ease-out', open && 'rotate-180')} />
          </button>
        )}
      </div>
      {children.length > 0 && (
        <div id={panelId} hidden={!open} className="pb-1.5 pl-[1.875rem]">
          {children.map((child) => <CheckRow key={child.id} checked={isChecked(child)} onChange={() => toggle(child)}>{child.name}</CheckRow>)}
        </div>
      )}
    </div>
  );
};

const priceText = (value: number | null) => (value === null ? '' : String(value));

const PriceFields = ({ filters, onChange }: Pick<ShopFiltersProps, 'filters' | 'onChange'>) => {
  const [min, setMin] = useState(priceText(filters.min));
  const [max, setMax] = useState(priceText(filters.max));
  useEffect(() => { setMin(priceText(filters.min)); setMax(priceText(filters.max)); }, [filters.min, filters.max]);

  const apply = () => {
    let low = min === '' ? null : Number(min);
    let high = max === '' ? null : Number(max);
    if (low !== null && high !== null && low > high) [low, high] = [high, low];
    if (low !== filters.min || high !== filters.max) onChange({ min: low, max: high });
  };
  const input = (label: string, value: string, set: (text: string) => void, placeholder: string) => (
    <label className="min-w-0 flex-1 text-sm text-gray-600">
      {label}
      <span className="relative mt-1 block">
        <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-base text-gray-600">₹</span>
        <input
          inputMode="numeric"
          value={value}
          placeholder={placeholder}
          onChange={(event) => set(event.target.value.replace(/\D/g, '').slice(0, 7))}
          onBlur={apply}
          onKeyDown={(event) => { if (event.key === 'Enter') apply(); }}
          className="field pl-7"
        />
      </span>
    </label>
  );
  return <div className="flex gap-2.5">{input('From', min, setMin, '0')}{input('To', max, setMax, 'Any')}</div>;
};

const BRANDS_SHOWN = 8;

const ShopFilters = ({ filters, onChange, categories, brands }: ShopFiltersProps) => {
  const [allBrands, setAllBrands] = useState(false);
  const roots = categories
    .filter((category) => !category.parent_id || !categories.some((row) => row.id === category.parent_id))
    .sort((a, b) => categoryDisplayName(a.slug, a.name).localeCompare(categoryDisplayName(b.slug, b.name)));
  const shownBrands = allBrands ? brands : brands.filter((brand, index) => index < BRANDS_SHOWN || includesFacet(filters.brand, brand.slug));

  return (
    <div>
      <Section title="Category">
        {roots.map((root) => <CategoryBranch key={root.id} root={root} all={categories} filters={filters} onChange={onChange} />)}
        {!roots.length && <p className="text-gray-600">No categories match.</p>}
      </Section>
      {brands.length > 0 && (
        <Section title="Brand">
          {shownBrands.map((brand) => (
            <CheckRow key={brand.slug} count={brand.count} checked={includesFacet(filters.brand, brand.slug)} onChange={() => onChange({ brand: toggleFacet(filters.brand, brand.slug) })}>
              {brand.name}
            </CheckRow>
          ))}
          {brands.length > BRANDS_SHOWN && (
            <button type="button" onClick={() => setAllBrands((value) => !value)} className="link mt-1.5 min-h-9">
              {allBrands ? 'Show fewer brands' : `Show all ${brands.length} brands`}
            </button>
          )}
        </Section>
      )}
      <Section title="Price"><PriceFields filters={filters} onChange={onChange} /></Section>
    </div>
  );
};

export default ShopFilters;
