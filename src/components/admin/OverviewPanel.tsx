import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { dailyTotals, findPriceWarnings } from '@/lib/adminInsights';
import { countsAsRevenue } from '@/lib/adminOrders';
import { formatRupees } from '@/lib/money';
import { getProductCounts } from '@/lib/productCounts';
import { cn } from '@/lib/utils';
import { orderTone, statusLabel } from './OrdersPanel';
import { Badge, LoadState, PanelHeading } from './ui';
import { useAdminOrders, useAdminProducts } from './useAdminData';

const RANGES = [7, 30, 90];
const LOW_STOCK = 10;
const compactRupees = (value: number) => (value >= 100_000 ? `₹${+(value / 100_000).toFixed(1)}L` : value >= 1000 ? `₹${+(value / 1000).toFixed(1)}k` : `₹${value}`);

interface OverviewPanelProps {
  onOpen: (tab: string, extra?: Record<string, string>) => void;
}

const OverviewPanel = ({ onOpen }: OverviewPanelProps) => {
  const orders = useAdminOrders();
  const products = useAdminProducts();
  const [range, setRange] = useState(30);

  const days = useMemo(() => dailyTotals(orders.data ?? [], range), [orders.data, range]);
  const earned = days.reduce((sum, day) => sum + day.revenue, 0);
  const placed = days.reduce((sum, day) => sum + day.orders, 0);
  const total = (orders.data ?? []).filter(countsAsRevenue).reduce((sum, order) => sum + (Number(order.total_amount) || 0), 0);
  const open = (orders.data ?? []).filter((order) => ['confirmed', 'processing'].includes(order.status) || (order.status === 'pending' && order.payment_method === 'upi_on_delivery'));
  const counts = getProductCounts(products.data, products.data);
  const low = useMemo(() => (products.data ?? []).filter((product) => product.is_active !== false && Number(product.stock) <= LOW_STOCK), [products.data]);
  const warnings = useMemo(() => findPriceWarnings(products.data ?? []), [products.data]);

  const figure = (label: string, value: string, note: string, onClick: () => void, urgent = false) => (
    <button type="button" onClick={onClick} className={cn('flex flex-col items-start rounded-md border border-gray-200 bg-white p-5 text-left transition-colors duration-150 hover:border-gray-900', urgent && 'border-signal bg-signal')}>
      <span className="block font-medium">{label}</span>
      <span className="mt-1.5 block text-4xl font-bold leading-none tracking-tight">{value}</span>
      <span className={cn('mt-2 block', urgent ? 'text-gray-900' : 'text-gray-600')}>{note}</span>
    </button>
  );

  return (
    <>
      <PanelHeading title="Overview" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {figure('Orders to handle', orders.data ? String(open.length) : '…', open.length ? 'Confirm, pack or ship these' : 'Nothing waiting', () => onOpen('orders', { status: 'open' }), open.length > 0)}
        {figure('Revenue, all time', orders.data ? `₹${formatRupees(Math.round(total))}` : '…', 'Paid online, plus UPI once delivered', () => onOpen('orders'))}
        {figure('Live products', products.data ? counts.live.toLocaleString('en-IN') : '…', products.data ? `${counts.draft} drafts, ${counts.total.toLocaleString('en-IN')} in total` : 'Loading…', () => onOpen('products'))}
        {figure('Low stock', products.data ? String(low.length) : '…', `Live products with ${LOW_STOCK} or fewer left`, () => onOpen('products', { stock: 'low' }))}
      </div>

      <section aria-labelledby="revenue-title" className="mt-6 rounded-md border border-gray-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="revenue-title" className="font-medium">Revenue, last {range} days</h2>
            <p className="mt-1 text-3xl font-bold leading-none tracking-tight">₹{formatRupees(Math.round(earned))}</p>
            <p className="mt-2 text-gray-600">{placed} {placed === 1 ? 'order' : 'orders'} placed</p>
          </div>
          <div role="group" aria-label="Period" className="flex rounded-md border border-gray-300 p-0.5">
            {RANGES.map((option) => (
              <button key={option} type="button" aria-pressed={range === option} onClick={() => setRange(option)} className={cn('min-h-9 rounded px-3.5 font-medium', range === option ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100')}>{option} days</button>
            ))}
          </div>
        </div>
        {orders.data ? (
          <>
            <div className="mt-5 h-64" role="img" aria-label={`Revenue by day for the last ${range} days, ₹${formatRupees(Math.round(earned))} in total. The table below lists every day.`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={days} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap={range > 30 ? 1 : '22%'}>
                  <CartesianGrid vertical={false} stroke="#efefec" />
                  <XAxis dataKey="label" axisLine={{ stroke: '#c8c8c1' }} tickLine={false} tick={{ fontSize: 13, fill: '#6b6b64' }} minTickGap={36} />
                  <YAxis width={52} axisLine={false} tickLine={false} tick={{ fontSize: 13, fill: '#6b6b64' }} tickFormatter={compactRupees} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: '#efefec' }}
                    content={({ active, payload }) => {
                      const day = active ? payload?.[0]?.payload as (typeof days)[number] | undefined : undefined;
                      return day ? (
                        <div className="rounded-md bg-gray-900 px-3 py-2 leading-snug text-white">
                          <p className="text-gray-300">{day.label}</p>
                          <p className="text-lg font-bold">₹{formatRupees(Math.round(day.revenue))}</p>
                          <p>{day.orders} {day.orders === 1 ? 'order' : 'orders'}</p>
                        </div>
                      ) : null;
                    }}
                  />
                  <Bar dataKey="revenue" fill="#141412" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-4">
              <summary className="link inline-block cursor-pointer list-none">Show as a table</summary>
              <div className="mt-3 max-h-72 overflow-y-auto">
                <table className="w-full max-w-md text-left">
                  <thead><tr className="border-b border-gray-300 text-gray-600"><th className="py-2 font-medium">Day</th><th className="py-2 text-right font-medium">Orders</th><th className="py-2 text-right font-medium">Revenue</th></tr></thead>
                  <tbody>{[...days].reverse().map((day) => <tr key={day.day} className="border-b border-gray-100"><td className="py-1.5">{day.label}</td><td className="text-right">{day.orders}</td><td className="text-right">₹{formatRupees(Math.round(day.revenue))}</td></tr>)}</tbody>
                </table>
              </div>
            </details>
          </>
        ) : <div className="mt-5"><LoadState what="orders" pending={orders.isPending} error={orders.isError} retry={() => orders.refetch()} /></div>}
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="recent-title" className="rounded-md border border-gray-200 bg-white p-5">
          <h2 id="recent-title" className="title text-xl">Latest orders</h2>
          {orders.data?.length ? (
            <ul className="mt-3 divide-y divide-gray-100">
              {orders.data.slice(0, 6).map((order) => (
                <li key={order.id}>
                  <button type="button" onClick={() => onOpen('orders', { q: order.id.slice(0, 8) })} className="flex w-full items-center gap-4 py-2.5 text-left hover:bg-gray-50">
                    <span className="min-w-0 flex-1 leading-tight"><span className="block truncate font-medium">{order.customerName || 'No name'}</span><span className="text-gray-600">{new Date(order.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></span>
                    <Badge tone={orderTone(order.status)}>{statusLabel(order.status)}</Badge>
                    <span className="w-24 text-right font-semibold">₹{formatRupees(Math.round(Number(order.total_amount) || 0))}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-gray-600">{orders.data ? 'No orders yet.' : ''}</p>}
        </section>
        <section aria-labelledby="prices-title" className="rounded-md border border-gray-200 bg-white p-5">
          <h2 id="prices-title" className="title text-xl">Prices worth checking</h2>
          <p className="mt-1 text-gray-600">Far from similar products of the same brand, often a missing digit.</p>
          {warnings.length ? (
            <ul className="mt-3 divide-y divide-gray-100">
              {warnings.slice(0, 6).map(({ product, price, typical }) => (
                <li key={product.id}>
                  <button type="button" onClick={() => onOpen('products', { edit: product.id })} className="flex w-full items-center gap-4 py-2.5 text-left hover:bg-gray-50">
                    <span className="min-w-0 flex-1 leading-tight"><span className="line-clamp-1 font-medium">{product.name}</span><span className="text-gray-600">Similar ones are around ₹{formatRupees(typical)}</span></span>
                    <span className="font-semibold text-destructive">₹{formatRupees(price)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3">{products.data ? 'Nothing looks off.' : ''}</p>}
        </section>
      </div>
    </>
  );
};

export default OverviewPanel;
