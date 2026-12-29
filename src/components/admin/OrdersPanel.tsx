import { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { toast } from 'sonner';
import { setOrderStatus, type AdminOrder } from '@/api/admin';
import OpenInMapsLink from '@/components/OpenInMapsLink';
import ProductImage from '@/components/product/ProductImage';
import { useHistoryState } from '@/hooks/useHistoryState';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { cleanContactPhone, formatOrderAmount, formatOrderDiscount, getOrderStatusOptions, getPaymentStatusInfo } from '@/lib/adminOrders';
import { getErrorMessage } from '@/lib/errors';
import { isValidCoordinate, toCoordinate } from '@/lib/location';
import { getPaymentMethodLabel } from '@/lib/paymentMethods';
import { cn } from '@/lib/utils';
import { Badge, LoadState, Pager, PanelHeading, useConfirm, type Tone } from './ui';
import { useAdminOrders, useRefreshAdmin } from './useAdminData';

export const statusLabel = (status: string) => status.charAt(0).toUpperCase() + status.slice(1);
export const orderTone = (status: string): Tone =>
  status === 'delivered' ? 'good' : status === 'cancelled' ? 'bad' : status === 'shipped' ? 'neutral' : 'warn';

const FILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'open', label: 'To handle', test: (order: AdminOrder) => ['confirmed', 'processing'].includes(order.status) || (order.status === 'pending' && order.payment_method === 'upi_on_delivery') },
  { key: 'unpaid', label: 'Payment not finished', test: (order: AdminOrder) => order.status === 'pending' && order.payment_method !== 'upi_on_delivery' },
  { key: 'shipped', label: 'Shipped', test: (order: AdminOrder) => order.status === 'shipped' },
  { key: 'delivered', label: 'Delivered', test: (order: AdminOrder) => order.status === 'delivered' },
  { key: 'cancelled', label: 'Cancelled', test: (order: AdminOrder) => order.status === 'cancelled' },
];
const PAGE_SIZE = 25;

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0"><dt className="text-gray-600">{label}</dt><dd className="mt-0.5 [overflow-wrap:anywhere]">{children}</dd></div>
);

/** Older orders have no phone, map pin or breakdown, so every part shows only when recorded. */
const OrderDetails = ({ order }: { order: AdminOrder }) => {
  const payment = getPaymentStatusInfo(order);
  const phone = cleanContactPhone(order.contact_phone);
  const digits = phone?.replace(/\D/g, '').slice(-10);
  const place = typeof order.delivery_location_label === 'string' ? order.delivery_location_label.trim() : '';
  const hasPin = isValidCoordinate(toCoordinate(order.delivery_latitude), toCoordinate(order.delivery_longitude));
  const discount = formatOrderDiscount(order);
  const lines = [['Subtotal', formatOrderAmount(order.subtotal_amount)], ['Shipping', formatOrderAmount(order.shipping_amount)], ['Total', formatOrderAmount(order.total_amount)]].filter(([, value]) => value);

  return (
    <div className="grid gap-6 border-t border-gray-200 bg-gray-50 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <ul className="space-y-2.5">
          {(order.order_items ?? []).map((item) => (
            <li key={item.id} className="flex items-center gap-3 leading-snug">
              <span className="h-14 w-14 shrink-0 rounded bg-white p-1"><ProductImage src={item.product_image_snapshot || '/placeholder.svg'} /></span>
              <span className="min-w-0 flex-1"><span className="line-clamp-2 font-medium">{item.product_name_snapshot || 'Product no longer listed'}{item.variant_label ? ` (${item.variant_label})` : ''}</span><span className="text-gray-600">Qty {item.quantity}</span></span>
              <span className="shrink-0 font-semibold">{formatOrderAmount((Number(item.price) || 0) * (Number(item.quantity) || 0))}</span>
            </li>
          ))}
          {!order.order_items?.length && <li className="text-gray-600">No items were recorded for this order.</li>}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-gray-300 pt-3">
          {lines.map(([label, value]) => <div key={label} className={cn('flex justify-between gap-4', label === 'Total' && 'text-lg font-bold')}><dt>{label}</dt><dd>{value}</dd></div>)}
          {discount && <div className="pt-1 text-[#14532d]">{discount}</div>}
        </dl>
      </div>
      <dl className="grid content-start gap-4 sm:grid-cols-2">
        <Fact label="Deliver to">{order.address || 'Not recorded'}</Fact>
        <Fact label="Payment">{getPaymentMethodLabel(order)}<span className="mt-1 block"><Badge tone={payment.tone}>{payment.label}</Badge></span></Fact>
        {phone && (
          <Fact label="Phone">
            <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="link">{phone}</a>
            {digits?.length === 10 && <a href={`https://wa.me/91${digits}?text=${encodeURIComponent(`Hello from Katta Interiors, about your order ${order.id.slice(0, 8)}:`)}`} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center gap-1.5 font-semibold"><WhatsAppIcon className="h-4 w-4" />Message customer</a>}
          </Fact>
        )}
        {(hasPin || place) && <Fact label="Map pin">{hasPin ? <OpenInMapsLink latitude={order.delivery_latitude} longitude={order.delivery_longitude} label={place || null} /> : place}</Fact>}
        <Fact label="Full order ID"><span className="text-sm">{order.id}</span></Fact>
      </dl>
    </div>
  );
};

interface OrdersPanelProps { initialStatus?: string; initialQuery?: string }

const OrdersPanel = ({ initialStatus = 'all', initialQuery = '' }: OrdersPanelProps) => {
  const { data: orders, isPending, isError, refetch } = useAdminOrders();
  const refresh = useRefreshAdmin();
  const confirm = useConfirm();
  const [status, setStatus] = useHistoryState('status', FILTERS.some((filter) => filter.key === initialStatus) ? initialStatus : 'all');
  const [query, setQuery] = useHistoryState('query', initialQuery);
  const [expanded, setExpanded] = useHistoryState<string | null>('expanded', null);
  const [saving, setSaving] = useState<string | null>(null);
  const [page, setPage] = useHistoryState('page', 0);

  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    const digits = text.replace(/\D/g, '');
    const test = FILTERS.find((filter) => filter.key === status)!.test;
    return (orders ?? []).filter((order) => test(order) && (
      !text || order.id.toLowerCase().startsWith(text) || (order.customerName ?? '').toLowerCase().includes(text) ||
      (order.address ?? '').toLowerCase().includes(text) || (digits.length >= 4 && (order.contact_phone ?? '').replace(/\D/g, '').includes(digits))
    ));
  }, [orders, status, query]);
  const pages = Math.ceil(shown.length / PAGE_SIZE);
  const current = Math.min(page, Math.max(0, pages - 1));

  const change = async (order: AdminOrder, next: string) => {
    // Cancelling is final: the database never reopens a cancelled order.
    if (next === 'cancelled' && !(await confirm({ title: 'Cancel this order?', text: 'A cancelled order can’t be reopened. Any stock held for it goes back on sale.', action: 'Cancel order' }))) return;
    setSaving(order.id);
    try {
      await setOrderStatus(order.id, next);
      toast.success(`Order ${order.id.slice(0, 8)} is now ${next}`);
      await refresh();
    } catch (error) {
      toast.error(`The status was not changed: ${getErrorMessage(error)}`);
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <PanelHeading title="Orders" />
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div role="group" aria-label="Filter by status" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {FILTERS.map((filter) => (
            <button key={filter.key} type="button" aria-pressed={status === filter.key} onClick={() => { setStatus(filter.key); setPage(0); }} className={cn('min-h-10 shrink-0 rounded-md px-3.5 font-medium', status === filter.key ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 ring-1 ring-inset ring-gray-300 hover:ring-gray-900')}>
              {filter.label} <span className={status === filter.key ? 'text-gray-300' : 'text-gray-500'}>{(orders ?? []).filter(filter.test).length}</span>
            </button>
          ))}
        </div>
        <label className="relative block xl:w-80">
          <span className="sr-only">Search orders</span>
          <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600" />
          <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Name, phone, area or order ID" className="field pl-9" />
        </label>
      </div>

      <LoadState what="orders" pending={isPending} error={isError && !orders} retry={() => refetch()} />
      {orders && (shown.length ? (
        <>
          <ul className="space-y-2">
            {shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((order) => {
              const open = expanded === order.id;
              return (
                <li key={order.id} className="overflow-hidden rounded-md border border-gray-200 bg-white">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(0,1fr)_11rem_8rem_11rem_2.75rem]">
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-lg font-semibold">{order.customerName || 'No name'}</p>
                      <p className="text-gray-600">{order.id.slice(0, 8)}, {new Date(order.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
                      {order.inventory_issue && <p className="mt-1 font-semibold text-destructive">Check stock before packing</p>}
                    </div>
                    <p className="hidden text-gray-700 lg:block">{getPaymentMethodLabel(order).replace(' (Razorpay)', '')}</p>
                    <p className="text-right text-lg font-bold">{formatOrderAmount(order.total_amount)}</p>
                    <select aria-label={`Status of order ${order.id.slice(0, 8)}`} value={order.status} disabled={saving === order.id || order.status === 'cancelled'} onChange={(event) => change(order, event.target.value)} className="field font-medium">
                      {getOrderStatusOptions(order).map((option) => <option key={option} value={option}>{statusLabel(option)}</option>)}
                    </select>
                    <button type="button" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} details of order ${order.id.slice(0, 8)}`} onClick={() => setExpanded(open ? null : order.id)} className="flex h-11 w-11 items-center justify-center justify-self-end rounded-md hover:bg-gray-100">
                      <ChevronDown className={cn('h-5 w-5 transition-transform duration-200 ease-out', open && 'rotate-180')} />
                    </button>
                  </div>
                  {open && <OrderDetails order={order} />}
                </li>
              );
            })}
          </ul>
          <Pager page={current} pages={pages} onPage={setPage} />
        </>
      ) : (
        <p className="rounded-md bg-white px-5 py-10 text-gray-700">{orders.length ? 'No orders match this filter.' : 'No orders yet. New ones appear here by themselves.'}</p>
      ))}
    </>
  );
};

export default OrdersPanel;
