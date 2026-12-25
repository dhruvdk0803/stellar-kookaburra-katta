import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { countsAsRevenue } from '@/lib/adminOrders';
import { formatRupees } from '@/lib/money';
import { Badge, LoadState, Pager, PanelHeading } from './ui';
import { useAdminCustomers, useAdminOrders } from './useAdminData';

const PAGE_SIZE = 40;

const CustomersPanel = ({ onOpenOrders }: { onOpenOrders: (name: string) => void }) => {
  const customers = useAdminCustomers();
  const { data: orders } = useAdminOrders();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const rows = useMemo(() => {
    const stats = new Map<string, { orders: number; spent: number; last: string; phone: string }>();
    (orders ?? []).forEach((order) => {
      const entry = stats.get(order.user_id) ?? { orders: 0, spent: 0, last: order.created_at, phone: order.contact_phone ?? '' };
      entry.orders += 1;
      if (countsAsRevenue(order)) entry.spent += Number(order.total_amount) || 0;
      if (order.created_at > entry.last) entry.last = order.created_at;
      stats.set(order.user_id, entry);
    });
    const text = query.trim().toLowerCase();
    return (customers.data ?? [])
      .map((customer) => ({ ...customer, phone: customer.phone || stats.get(customer.id)?.phone || '', stats: stats.get(customer.id) }))
      .filter((customer) => !text || `${customer.name ?? ''} ${customer.email} ${customer.phone}`.toLowerCase().includes(text))
      .sort((a, b) => (b.stats?.spent ?? 0) - (a.stats?.spent ?? 0) || (b.stats?.orders ?? 0) - (a.stats?.orders ?? 0) || b.created_at.localeCompare(a.created_at));
  }, [customers.data, orders, query]);
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const current = Math.min(page, Math.max(0, pages - 1));
  const day = (value: string) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <>
      <PanelHeading title="Customers" note={customers.data ? `${customers.data.length} accounts, biggest buyers first` : undefined}>
        <label className="relative block w-full sm:w-72">
          <span className="sr-only">Search customers</span>
          <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600" />
          <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Name, email or phone" className="field pl-9" />
        </label>
      </PanelHeading>
      <LoadState what="customers" pending={customers.isPending} error={customers.isError && !customers.data} retry={() => customers.refetch()} />
      {customers.data && (
        <>
          <div className="overflow-x-auto rounded-md border border-gray-200 bg-white">
            <table className="w-full min-w-[44rem] text-left">
              <thead><tr className="border-b border-gray-200 text-gray-600">{['Name', 'Phone', 'Orders', 'Spent', 'Last order', 'Joined'].map((title, index) => <th key={title} className={`px-4 py-3 font-medium ${index === 2 || index === 3 ? 'text-right' : ''}`}>{title}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-100">
                {rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((customer) => (
                  <tr key={customer.id}>
                    <td className="px-4 py-3 font-medium">{customer.name || 'No name'} {customer.role === 'admin' && <Badge tone="warn">Admin</Badge>}<span className="block font-normal text-gray-600">{customer.email}</span></td>
                    <td className="px-4 py-3">{customer.phone ? <a href={`tel:${customer.phone}`} className="hover:underline">{customer.phone}</a> : <span className="text-gray-500">None</span>}</td>
                    <td className="px-4 py-3 text-right">{customer.stats && customer.name ? <button type="button" onClick={() => onOpenOrders(customer.name!)} className="link">{customer.stats.orders}</button> : customer.stats?.orders ?? 0}</td>
                    <td className="px-4 py-3 text-right font-semibold">₹{formatRupees(Math.round(customer.stats?.spent ?? 0))}</td>
                    <td className="whitespace-nowrap px-4 py-3">{customer.stats ? day(customer.stats.last) : <span className="text-gray-500">Never</span>}</td>
                    <td className="whitespace-nowrap px-4 py-3">{day(customer.created_at)}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={6} className="px-4 py-10 text-gray-700">No customers match.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pager page={current} pages={pages} onPage={setPage} />
        </>
      )}
    </>
  );
};

export default CustomersPanel;
