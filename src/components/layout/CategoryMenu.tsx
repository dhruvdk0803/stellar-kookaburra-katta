import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { useCategoryTree } from '@/hooks/useCatalog';
import { categoryShopUrl } from '@/lib/catalog';
import { categoryDisplayName } from '@/lib/homeCatalog';
import { cn } from '@/lib/utils';

const INLINE_LINKS = 6;

/** Desktop category bar: the biggest ranges as links, everything else in one panel. */
const CategoryMenu = () => {
  const { data: tree = [] } = useCategoryTree();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const current = new URLSearchParams(location.search).get('category');

  useEffect(() => setOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative border-t border-gray-200">
      <nav aria-label="Categories" className="wrap flex h-12 items-stretch gap-6 xl:gap-8">
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls="category-panel"
          onClick={() => setOpen((value) => !value)}
          className="inline-flex shrink-0 items-center gap-1.5 font-semibold"
        >
          All categories
          <ChevronDown aria-hidden="true" className={cn('h-4 w-4 transition-transform duration-200 ease-out', open && 'rotate-180')} />
        </button>
        <span aria-hidden="true" className="my-3.5 w-px shrink-0 bg-gray-200" />
        <div className="flex min-w-0 flex-1 items-stretch gap-6 overflow-hidden xl:gap-8">
          {tree.slice(0, INLINE_LINKS).map((root) => (
            <Link
              key={root.id}
              to={categoryShopUrl(root.slug)}
              aria-current={current === root.slug ? 'page' : undefined}
              className={cn(
                'inline-flex shrink-0 items-center border-b-[3px] border-t-[3px] border-transparent text-gray-700 transition-colors duration-150 hover:text-gray-900',
                current === root.slug && 'border-b-signal font-semibold text-gray-900',
              )}
            >
              {categoryDisplayName(root.slug, root.name)}
            </Link>
          ))}
        </div>
        <Link to="/projects" className="hidden shrink-0 items-center text-gray-700 hover:text-gray-900 xl:inline-flex">Projects</Link>
        <Link to="/contact" className="inline-flex shrink-0 items-center text-gray-700 hover:text-gray-900">Contact</Link>
      </nav>

      <div
        id="category-panel"
        hidden={!open}
        className="absolute inset-x-0 top-full z-40 max-h-[calc(100vh-10rem)] overflow-y-auto border-y border-gray-200 bg-white shadow-[0_24px_40px_-24px_rgba(20,20,18,0.35)]"
      >
        <div className="wrap columns-3 gap-10 py-8 xl:columns-4">
          {tree.map((root) => (
            <div key={root.id} className="mb-7 break-inside-avoid">
              <Link to={categoryShopUrl(root.slug)} className="flex items-baseline justify-between gap-3 text-lg font-semibold leading-snug hover:underline hover:decoration-signal hover:decoration-2 hover:underline-offset-4">
                {categoryDisplayName(root.slug, root.name)}
                <span className="text-sm font-normal text-gray-500">{root.productCount}</span>
              </Link>
              {root.children.length > 0 && (
                <ul className="mt-1.5 space-y-0.5">
                  {root.children.map((child) => (
                    <li key={child.id}>
                      <Link to={categoryShopUrl(child.slug)} className="block py-0.5 text-gray-600 hover:text-gray-900 hover:underline hover:underline-offset-4">{child.name}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default CategoryMenu;
