import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { fetchProductsByIds } from '@/api/catalog';
import { formatRupees } from '@/lib/money';
import { cn } from '@/lib/utils';

// Real laminates from the catalogue. The textures are cropped from each
// product's own scan; prices are read live, and a sheet that is no longer sold
// simply shows no price or product link.
const SHEETS = [
  { id: '3ab08556-d18a-4f4c-98ed-18609ad2375a', name: 'Mochoa', code: '1659 SF', file: '1659-sf-mochoa', light: false },
  { id: 'b328363e-91e4-4d1d-a0f0-04c5718b85c8', name: 'Black Travertine', code: '1619 HG', file: '1619-hg-black-travertine', light: false },
  { id: 'e551489a-c6bc-43cb-8f01-8f38cbff4362', name: 'Glasgow Teak', code: '1646 BM', file: '1646-bm-glasgow-teak', light: true },
  { id: '7f714f80-91cd-4c89-bba1-f01c6b2fe57e', name: 'Black Calcutta', code: '1621 HG', file: '1621-hg-black-calcutta', light: true },
  { id: '8972ba55-0d94-4736-a575-743661c31e37', name: 'Pista Green', code: '1024 ST', file: '1024-st-pista-green', light: true },
  { id: '86fc11a5-2220-4a00-bc2e-4230a386819a', name: 'Light Alpine', code: '1628 SF', file: '1628-sf-light-alpine', light: true },
  { id: '651ed958-60d0-44f5-b578-02b885f03a14', name: 'Gold Travertine', code: '1616 ST', file: '1616-st-gold-travertine', light: true },
];

/** Laminates standing in a rack, edges showing. Choosing one pulls it out. */
const SheetRack = ({ className }: { className?: string }) => {
  const [selected, setSelected] = useState(0);
  const { data: products } = useQuery({
    queryKey: ['sheet-rack'],
    queryFn: () => fetchProductsByIds(SHEETS.map((sheet) => sheet.id)),
    staleTime: 5 * 60_000,
  });
  const sheet = SHEETS[selected];
  const product = products?.find((row) => row.id === sheet.id);

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div role="group" aria-label="Laminate samples" className="flex min-h-0 flex-1 gap-1 sm:gap-1.5">
        {SHEETS.map((item, index) => {
          const active = index === selected;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              aria-label={`${item.name}, laminate ${item.code}`}
              onClick={() => setSelected(index)}
              className={cn(
                'relative min-w-0 basis-0 overflow-hidden bg-gray-200 bg-cover bg-center transition-[flex-grow] duration-500 ease-out',
                active ? 'grow-[8] cursor-default' : 'grow cursor-pointer',
              )}
              style={{ backgroundImage: `url(/images/home/sheets/${item.file}.webp)` }}
            >
              {/* Cut edge of the sheet: a dark core line down one side. */}
              <span aria-hidden="true" className="absolute inset-y-0 right-0 w-[3px] bg-gray-950/45" />
              <span
                aria-hidden="true"
                className={cn(
                  'absolute bottom-3 left-1/2 hidden origin-left -translate-y-1/2 -rotate-90 whitespace-nowrap text-sm font-semibold transition-opacity duration-150 sm:block',
                  item.light ? 'text-gray-900' : 'text-white',
                  active && 'opacity-0',
                )}
              >
                {item.code}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex min-h-[4.25rem] items-center justify-between gap-4 bg-gray-900 px-4 py-3 text-white sm:px-5" aria-live="polite">
        <p className="min-w-0 leading-tight">
          <span className="block truncate text-lg font-semibold">{sheet.name}</span>
          <span className="block truncate text-sm text-gray-300">Rockstar 0.8mm, {sheet.code}{product ? `, ₹${formatRupees(product.price)} a sheet` : ''}</span>
        </p>
        <Link
          to={product ? `/product/${product.id}` : '/shop?category=sunmica'}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 font-semibold text-signal underline-offset-4 hover:underline"
        >
          {product ? 'See this sheet' : 'See laminates'} <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
};

export default SheetRack;
