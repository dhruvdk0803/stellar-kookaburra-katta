import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BadgePercent, FileSpreadsheet, LayoutDashboard, LayoutGrid, LogOut, Package, ShoppingBag, Store, Tag, Users } from 'lucide-react';
import BrandsPanel from '@/components/admin/BrandsPanel';
import BulkProductUpload from '@/components/admin/BulkProductUpload';
import CategoriesPanel from '@/components/admin/CategoriesPanel';
import CustomersPanel from '@/components/admin/CustomersPanel';
import OrdersPanel from '@/components/admin/OrdersPanel';
import OverviewPanel from '@/components/admin/OverviewPanel';
import ProductsPanel from '@/components/admin/ProductsPanel';
import RandomDiscountSettings from '@/components/admin/RandomDiscountSettings';
import { ConfirmProvider, PanelHeading } from '@/components/admin/ui';
import { useAdminBrands, useAdminCategories, useAdminOrders, useRefreshAdmin } from '@/components/admin/useAdminData';
import Logo from '@/components/layout/Logo';
import PageShell from '@/components/layout/PageShell';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

const TABS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'orders', label: 'Orders', icon: ShoppingBag },
  { key: 'products', label: 'Products', icon: Package },
  { key: 'categories', label: 'Categories', icon: LayoutGrid },
  { key: 'brands', label: 'Brands', icon: Tag },
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'discounts', label: 'Discounts', icon: BadgePercent },
  { key: 'import', label: 'Import', icon: FileSpreadsheet },
];

const ImportPanel = () => {
  const { data: brands } = useAdminBrands();
  const { data: categories } = useAdminCategories();
  const refresh = useRefreshAdmin();
  return (
    <>
      <PanelHeading title="Import products" note="Add many products at once from a spreadsheet. You see every problem before anything is saved." />
      <div className="max-w-3xl">
        {brands && categories
          ? <BulkProductUpload brands={brands} categories={categories.map((row) => ({ ...row, parent_id: row.parent_id ?? null }))} onImported={refresh} />
          : <div className="shimmer h-72" />}
      </div>
    </>
  );
};

export const AdminWorkspace = ({ name, onSignOut }: { name: string; onSignOut: () => void }) => {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((item) => item.key === params.get('tab')) ?? TABS[0];
  const { data: orders } = useAdminOrders();
  const waiting = (orders ?? []).filter((order) => ['confirmed', 'processing'].includes(order.status) || (order.status === 'pending' && order.payment_method === 'upi_on_delivery')).length;
  const open = (key: string, extra: Record<string, string> = {}) => { setParams({ tab: key, ...extra }); window.scrollTo(0, 0); };
  useEffect(() => { document.title = `${tab.label} | Katta admin`; }, [tab.label]);

  return (
    <ConfirmProvider>
      <div className="min-h-dvh bg-gray-100 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="sticky top-0 z-30 bg-gray-900 text-white lg:flex lg:h-dvh lg:flex-col">
          <div className="flex h-16 items-center justify-between px-4 lg:h-20 lg:px-5">
            <Link to="/" aria-label="Katta Interior shop"><Logo inverted /></Link>
            <div className="flex lg:hidden">
              <Link to="/" aria-label="Open the shop" className="flex h-11 w-11 items-center justify-center"><Store className="h-5 w-5" /></Link>
              <button type="button" onClick={onSignOut} aria-label="Sign out" className="-mr-2 flex h-11 w-11 items-center justify-center"><LogOut className="h-5 w-5" /></button>
            </div>
          </div>
          <nav aria-label="Admin" className="no-scrollbar flex overflow-x-auto px-2 pb-2 lg:flex-1 lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:px-3">
            {TABS.map(({ key, label, icon: Icon }) => (
              <button key={key} type="button" aria-current={tab.key === key ? 'page' : undefined} onClick={() => open(key)} className={cn('flex min-h-11 shrink-0 items-center gap-3 rounded-md px-3 text-left font-medium text-gray-300 hover:text-white', tab.key === key && 'bg-signal font-semibold text-gray-900 hover:text-gray-900')}>
                <Icon aria-hidden="true" className="h-[1.125rem] w-[1.125rem]" />{label}
                {key === 'orders' && waiting > 0 && <span className={cn('ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold', tab.key === key ? 'bg-gray-900 text-white' : 'bg-signal text-gray-900')}>{waiting}</span>}
              </button>
            ))}
          </nav>
          <div className="hidden border-t border-gray-700 p-3 lg:block">
            <p className="truncate px-3 pb-1 pt-1 text-gray-400">{name}</p>
            <Link to="/" className="flex min-h-11 items-center gap-3 rounded-md px-3 text-gray-300 hover:text-white"><Store className="h-[1.125rem] w-[1.125rem]" />Open the shop</Link>
            <button type="button" onClick={onSignOut} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-gray-300 hover:text-white"><LogOut className="h-[1.125rem] w-[1.125rem]" />Sign out</button>
          </div>
        </aside>
        <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-9 lg:py-9">
          {/* The key restarts a screen when another one links to it with a filter. */}
          <div key={params.toString()} className="mx-auto max-w-[84rem]">
            {tab.key === 'overview' && <OverviewPanel onOpen={open} />}
            {tab.key === 'orders' && <OrdersPanel initialStatus={params.get('status') ?? undefined} initialQuery={params.get('q') ?? undefined} />}
            {tab.key === 'products' && <ProductsPanel initialStock={params.get('stock') ?? undefined} initialEdit={params.get('edit') ?? undefined} onImport={() => open('import')} />}
            {tab.key === 'categories' && <CategoriesPanel />}
            {tab.key === 'brands' && <BrandsPanel />}
            {tab.key === 'customers' && <CustomersPanel onOpenOrders={(q) => open('orders', { q })} />}
            {tab.key === 'discounts' && <><PanelHeading title="Discounts" /><RandomDiscountSettings /></>}
            {tab.key === 'import' && <ImportPanel />}
          </div>
        </main>
      </div>
    </ConfirmProvider>
  );
};

const Admin = () => {
  const { user, isLoading, signOut } = useAuth();
  const navigate = useNavigate();

  if (isLoading) return <main className="flex min-h-dvh items-center justify-center text-gray-600" role="status">Opening admin…</main>;
  if (user?.role !== 'admin') {
    return (
      <PageShell title="Admin">
        <div className="wrap py-20">
          <h1 className="title text-4xl">{user ? 'This account isn’t an admin' : 'Sign in to open admin'}</h1>
          <p className="mt-3 max-w-md text-lg text-gray-700">{user ? 'Sign out and use an administrator account instead.' : 'Use an administrator account.'}</p>
          <div className="mt-6">{user ? <Link to="/account" className="btn btn-ink">Go to my account</Link> : <Link to="/login?next=/admin" className="btn btn-ink">Sign in</Link>}</div>
        </div>
      </PageShell>
    );
  }
  return <AdminWorkspace name={user.name || user.email} onSignOut={async () => { await signOut(); navigate('/'); }} />;
};

export default Admin;
