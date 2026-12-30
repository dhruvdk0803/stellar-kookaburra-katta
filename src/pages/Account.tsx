import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { updateMyProfile, type User } from '@/api/auth';
import { fetchMyOrders, type OrderRow } from '@/api/orders';
import PageShell from '@/components/layout/PageShell';
import ProductImage from '@/components/product/ProductImage';
import { useAuth } from '@/contexts/AuthContext';
import { formatDiscountPercent } from '@/lib/discounts';
import { getErrorMessage } from '@/lib/errors';
import { formatRupees } from '@/lib/money';
import { getPaymentMethod, getPaymentMethodLabel, isUpiOnDeliveryOrder, UPI_ON_DELIVERY_DESCRIPTION } from '@/lib/paymentMethods';
import { whatsappLink } from '@/lib/site';
import { cn } from '@/lib/utils';

const toAmount = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
};

const STEPS = ['Placed', 'Confirmed', 'Shipped', 'Delivered'];
const STEP_OF: Record<string, number> = { pending: 0, confirmed: 1, processing: 1, shipped: 2, delivered: 3 };

const OrderProgress = ({ status }: { status: string }) => {
  if (status === 'cancelled') return <p className="font-semibold text-destructive">Cancelled</p>;
  const current = STEP_OF[status] ?? 0;
  return (
    <div role="img" aria-label={`Order status: ${status}`}>
      <div className="grid grid-cols-4 gap-1">
        {STEPS.map((step, index) => <span key={step} className={cn('h-1.5', index <= current ? 'bg-signal' : 'bg-gray-200')} />)}
      </div>
      <div className="mt-1.5 grid grid-cols-4 gap-1 text-sm">
        {STEPS.map((step, index) => <span key={step} className={index === current ? 'font-semibold' : 'text-gray-600'}>{step}</span>)}
      </div>
    </div>
  );
};

const OrderCard = ({ order }: { order: OrderRow }) => {
  const status = String(order.status).toLowerCase();
  const subtotal = toAmount(order.subtotal_amount);
  const discount = toAmount(order.discount_amount);
  const percent = toAmount(order.discount_percent);
  const shipping = toAmount(order.shipping_amount);
  const number = order.id.slice(0, 8);

  return (
    <article aria-label={`Order ${number}`} className="rounded-md border border-gray-200">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-gray-200 px-4 py-3.5 sm:px-6">
        <h3 className="text-lg font-semibold">{new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</h3>
        <p className="text-gray-600">Order {number}</p>
      </header>
      <div className="px-4 py-5 sm:px-6">
        <OrderProgress status={status} />
        {order.inventory_issue && <p className="mt-4 rounded-md bg-gray-100 px-4 py-3">We’re checking stock for part of this order and will contact you with an update.</p>}
        <ul className="mt-5 space-y-3">
          {order.order_items?.map((item) => {
            const name = item.product_name_snapshot || 'Product no longer listed';
            return (
              <li key={item.id} className="flex items-center gap-4 leading-snug">
                <span className="h-14 w-14 shrink-0 rounded bg-tile p-1.5"><ProductImage src={item.product_image_snapshot || '/placeholder.svg'} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium [overflow-wrap:anywhere]">{name}{item.variant_label ? ` (${item.variant_label})` : ''}</span>
                  <span className="text-gray-600">Qty {item.quantity}</span>
                </span>
                <span className="shrink-0 font-semibold">₹{formatRupees(Number(item.price) * item.quantity)}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <footer className="grid gap-5 border-t border-gray-200 px-4 py-4 sm:grid-cols-2 sm:px-6">
        <div className="text-gray-700">
          {getPaymentMethod(order) && <p>{getPaymentMethodLabel(order)}</p>}
          {isUpiOnDeliveryOrder(order) && !['cancelled', 'delivered'].includes(status) && <p>{UPI_ON_DELIVERY_DESCRIPTION}</p>}
          <a href={whatsappLink(`Hi Katta Interiors, I have a question about order ${number}.`)} target="_blank" rel="noopener noreferrer" className="link mt-1 inline-block">Get help with this order</a>
        </div>
        <dl className="space-y-1">
          {subtotal !== null && <div className="flex justify-between gap-4 text-gray-700"><dt>Subtotal</dt><dd>₹{formatRupees(subtotal, true)}</dd></div>}
          {discount !== null && discount > 0 && <div className="flex justify-between gap-4 text-[#1a6b3c]"><dt>Automatic random discount{percent ? ` (${formatDiscountPercent(percent)})` : ''}</dt><dd>−₹{formatRupees(discount, true)}</dd></div>}
          {subtotal !== null && shipping !== null && <div className="flex justify-between gap-4 text-gray-700"><dt>Shipping</dt><dd>{shipping > 0 ? `₹${formatRupees(shipping, true)}` : 'Free'}</dd></div>}
          <div className="flex items-baseline justify-between gap-4 font-bold"><dt>Total</dt><dd className="text-xl">₹{formatRupees(toAmount(order.total_amount) ?? 0, true)}</dd></div>
        </dl>
      </footer>
    </article>
  );
};

const ProfilePanel = ({ user }: { user: User }) => {
  const { refresh } = useAuth();
  const name = user.name ?? '';
  const phone = user.phone ?? '';
  const [form, setForm] = useState<{ name: string; phone: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setBusy(true);
    try {
      await updateMyProfile({ name: form.name.trim(), phone: form.phone.trim() });
      await refresh();
      setForm(null);
      toast.success('Details saved');
    } catch (error) {
      toast.error(`Your details were not saved: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  if (form) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div><label htmlFor="profile-name" className="mb-1.5 block font-medium">Full name</label><input id="profile-name" autoComplete="name" maxLength={60} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="field" /></div>
        <div><label htmlFor="profile-phone" className="mb-1.5 block font-medium">Mobile number</label><input id="profile-phone" type="tel" autoComplete="tel" maxLength={16} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="field" /></div>
        <div className="flex gap-2"><button type="submit" disabled={busy} className="btn btn-ink">{busy ? 'Saving…' : 'Save'}</button><button type="button" onClick={() => setForm(null)} className="btn btn-line">Cancel</button></div>
      </form>
    );
  }
  return (
    <>
      <p className="text-lg font-semibold">{name || 'Add your name'}</p>
      <p className="text-gray-700 [overflow-wrap:anywhere]">{user.email}</p>
      {phone && <p className="text-gray-700">{phone}</p>}
      <button type="button" onClick={() => setForm({ name, phone })} className="link mt-3 min-h-9">Edit details</button>
    </>
  );
};

const Account = () => {
  const { user, signOut, isLoading } = useAuth();
  const navigate = useNavigate();
  const { data: orders, isPending, isError, refetch } = useQuery({
    queryKey: ['my-orders', user?.id],
    queryFn: fetchMyOrders,
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!isLoading && !user) navigate('/login', { replace: true });
  }, [user, isLoading, navigate]);

  if (isLoading || !user) {
    return <PageShell title="Account"><div className="wrap space-y-4 py-14" aria-busy="true" aria-label="Loading your account"><div className="shimmer h-12 w-60" /><div className="shimmer h-64" /></div></PageShell>;
  }

  return (
    <PageShell title="Account">
      <div className="wrap grid items-start gap-x-16 gap-y-10 pb-20 pt-7 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="orders-title" className="order-2 min-w-0 lg:order-none">
          <h2 id="orders-title" className="title mb-5 text-2xl sm:text-3xl">Your orders</h2>
          {isPending ? (
            <div className="space-y-4"><div className="shimmer h-56" /><div className="shimmer h-56" /></div>
          ) : isError ? (
            <p>Your orders didn’t load. <button type="button" onClick={() => refetch()} className="link">Try again</button></p>
          ) : orders.length === 0 ? (
            <div className="rounded-md bg-gray-100 p-6 sm:p-8">
              <p className="text-lg">No orders yet. When you place one, you can follow it here.</p>
              <Link to="/shop" className="btn btn-signal mt-5">Shop materials</Link>
            </div>
          ) : (
            <div className="space-y-5">{orders.map((order) => <OrderCard key={order.id} order={order} />)}</div>
          )}
        </section>
        <aside className="order-1 lg:sticky lg:top-[9rem] lg:order-none">
          <h1 className="title mb-4 text-[2rem]">Account</h1>
          <ProfilePanel user={user} />
          <ul className="mt-6 border-t border-gray-200">
            {user.role === 'admin' && <li className="border-b border-gray-200"><Link to="/admin" className="block py-3 font-medium hover:underline">Admin panel</Link></li>}
            <li className="border-b border-gray-200"><Link to="/wishlist" className="block py-3 font-medium hover:underline">Wishlist</Link></li>
            <li className="border-b border-gray-200"><button type="button" onClick={async () => { await signOut(); navigate('/'); }} className="block w-full py-3 text-left font-medium hover:underline">Sign out</button></li>
            {user.role !== 'admin' && <li className="border-b border-gray-200"><Link to="/delete-account" className="block py-3 font-medium hover:underline">Delete account</Link></li>}
          </ul>
        </aside>
      </div>
    </PageShell>
  );
};

export default Account;
