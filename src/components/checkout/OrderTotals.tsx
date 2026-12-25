import { cn } from '@/lib/utils';
import { formatDiscountPercent, type OrderTotals as OrderTotalsData } from '@/lib/discounts';
import { formatRupees } from '@/lib/money';

interface OrderTotalsProps {
  totals: OrderTotalsData;
  /** True while the server is still deciding the discount: the figures are dimmed and provisional. */
  updating?: boolean;
  className?: string;
}

const row = 'flex items-baseline justify-between gap-4';

/** Shared by the cart and checkout so both always show the figures the server will charge. */
const OrderTotals = ({ totals, updating = false, className }: OrderTotalsProps) => (
  <dl className={cn('space-y-2 transition-opacity duration-150', updating && 'opacity-55', className)} aria-busy={updating}>
    <div className={row}>
      <dt className="text-gray-700">Subtotal, GST included</dt>
      <dd className="whitespace-nowrap">₹{formatRupees(totals.subtotal, true)}</dd>
    </div>
    {totals.discountAmount > 0 && (
      <div className={cn(row, 'font-medium text-[#1a6b3c]')}>
        <dt>Automatic random discount ({formatDiscountPercent(totals.discountPercent)})</dt>
        <dd className="whitespace-nowrap">−₹{formatRupees(totals.discountAmount, true)}</dd>
      </div>
    )}
    <div className={row}>
      <dt className="text-gray-700">Shipping</dt>
      <dd className="whitespace-nowrap">{totals.shipping > 0 ? `₹${formatRupees(totals.shipping, true)}` : 'Free'}</dd>
    </div>
    <div className={cn(row, 'border-t border-gray-300 pt-3')}>
      <dt className="text-lg font-bold">Total</dt>
      <dd className="whitespace-nowrap text-2xl font-bold">₹{formatRupees(totals.total, true)}</dd>
    </div>
  </dl>
);

export default OrderTotals;
