import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { searchProducts } from '@/api/catalog';
import ProductImage from '@/components/product/ProductImage';
import { cardPrice } from '@/lib/homeCatalog';
import { formatRupees } from '@/lib/money';
import { getProductPrimaryImage } from '@/lib/productImages';
import { displayProductName } from '@/lib/productName';
import { cn } from '@/lib/utils';

/** Search field with live results. Arrow keys move through them, Enter opens, Escape closes. */
const SearchBox = ({ className, onNavigate }: { className?: string; onNavigate?: () => void }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const urlSearch = params.get('search') ?? '';
  const [text, setText] = useState(urlSearch);
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => setText(urlSearch), [urlSearch]);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 220);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => setActive(-1), [term]);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  const enabled = term.length >= 2;
  const { data: results, isError } = useQuery({
    queryKey: ['search', term.toLowerCase()],
    queryFn: () => searchProducts(term),
    enabled,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const showPanel = open && enabled && text.trim().length >= 2;
  const items = results ?? [];

  const leave = (path: string) => {
    setOpen(false);
    inputRef.current?.blur();
    navigate(path);
    onNavigate?.();
  };
  const seeAll = () => {
    const query = text.trim();
    if (query) leave(`/shop?search=${encodeURIComponent(query)}`);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (!showPanel || !items.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current + step + items.length + 1) % (items.length + 1));
    }
  };

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (showPanel && items[active]) leave(`/product/${items[active].id}`);
          else seeAll();
        }}
      >
        <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-600" />
        <input
          ref={inputRef}
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          role="combobox"
          aria-label="Search products"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-activedescendant={active >= 0 && active < items.length ? `${listId}-${active}` : undefined}
          placeholder="Search hinge, kabja, walnut, 1 inch pipe"
          value={text}
          onChange={(event) => { setText(event.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="field h-12 border-gray-300 bg-gray-50 pl-11 pr-11 focus:bg-white"
        />
        {text && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => { setText(''); inputRef.current?.focus(); }}
            className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-gray-600 hover:text-gray-900"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </form>

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-md border border-gray-200 bg-white shadow-[0_12px_32px_-8px_rgba(20,20,18,0.22)]">
          {isError ? (
            <p className="p-4 text-gray-600">Search is not responding. Press Enter to try the full shop.</p>
          ) : !results ? (
            <p className="p-4 text-gray-600">Searching…</p>
          ) : items.length === 0 ? (
            <p className="p-4 text-gray-600">Nothing found for “{term}”. Try a shorter word or a brand name.</p>
          ) : (
            <>
              <ul id={listId} role="listbox" aria-label="Matching products" className="max-h-[60vh] overflow-y-auto py-1.5">
                {items.map((product, index) => {
                  const price = cardPrice(product);
                  return (
                    <li
                      key={product.id}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === active}
                      onPointerMove={() => setActive(index)}
                      onClick={() => leave(`/product/${product.id}`)}
                      className={cn('flex cursor-pointer items-center gap-3 px-3 py-2', index === active && 'bg-gray-100')}
                    >
                      <span className="h-12 w-12 shrink-0 rounded bg-tile p-1">
                        <ProductImage src={getProductPrimaryImage(product)} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1 font-medium">{displayProductName(product.name, product.brands?.name)}</span>
                        <span className="block text-sm text-gray-600">{product.brands?.name}</span>
                      </span>
                      {price && <span className="shrink-0 font-semibold">₹{formatRupees(price.amount)}</span>}
                    </li>
                  );
                })}
              </ul>
              <button type="button" onClick={seeAll} className="block w-full border-t border-gray-200 px-4 py-3 text-left font-semibold hover:bg-gray-50">
                See all results for “{text.trim()}”
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchBox;
