import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import DiscountProgress from '@/components/checkout/DiscountProgress';
import OrderTotals from '@/components/checkout/OrderTotals';
import PageShell from '@/components/layout/PageShell';
import ProductGrid from '@/components/product/ProductGrid';
import ProductImage from '@/components/product/ProductImage';
import QuantityStepper from '@/components/product/QuantityStepper';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import type { ProductSummary } from '@/api/catalog';
import { useCart } from '@/contexts/CartContext';
import { useCartDiscount } from '@/hooks/useCartDiscount';
import { useNewArrivals } from '@/hooks/useCatalog';
import { getCartSubtotal } from '@/lib/checkout';
import { calculateOrderTotals } from '@/lib/discounts';
import { formatRupees } from '@/lib/money';
import { whatsappLink } from '@/lib/site';

const EmptyCart = () => {
  const { data: products } = useNewArrivals(5);
  return (
    <PageShell title="Cart">
      <div className="wrap py-14 sm:py-20">
        <h1 className="title text-[2rem] sm:text-[2.75rem]">Your cart is empty</h1>
        <p className="mt-3 text-lg text-gray-700">Anything you add stays here, even if you close the page.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/shop" className="btn btn-signal">Shop materials</Link>
          <Link to="/wishlist" className="btn btn-line">Open wishlist</Link>
        </div>
        {products && products.length > 0 && (
          <section aria-labelledby="cart-ideas" className="mt-16 border-t border-gray-200 pt-10">
            <h2 id="cart-ideas" className="title mb-6 text-2xl">Recently added to the shop</h2>
            <ProductGrid products={products as unknown as ProductSummary[]} className="lg:grid-cols-5" />
          </section>
        )}
      </div>
    </PageShell>
  );
};

const Cart = () => {
  const { cart, updateQuantity, removeFromCart, clearCart, addToCart, cartCount } = useCart();
  // The server decides the discount for this exact cart; the rupee maths here
  // matches the server's, so the total shown is the total charged.
  const { percent, isLoading } = useCartDiscount(cart);
  if (cart.length === 0) return <EmptyCart />;

  const totals = calculateOrderTotals(getCartSubtotal(cart), percent);
  const listMessage = ['Hi Katta Interiors, I need help with this cart:', ...cart.map((item) => `${item.quantity} × ${item.name}`)].join('\n');

  const remove = (item: (typeof cart)[number]) => {
    removeFromCart(item.id);
    const { quantity, ...rest } = item;
    toast(`${item.name} removed`, { action: { label: 'Undo', onClick: () => addToCart(rest, quantity) } });
  };
  const clear = () => {
    const saved = [...cart];
    clearCart();
    toast('Cart cleared', { action: { label: 'Undo', onClick: () => saved.forEach(({ quantity, ...rest }) => addToCart(rest, quantity)) } });
  };

  return (
    <PageShell title="Cart">
      <div className="wrap pb-16 pt-7 sm:pt-10">
        <div className="mb-6 flex items-end justify-between gap-6">
          <h1 className="title text-[2rem] sm:text-[2.75rem]">Cart <span className="font-normal text-gray-500">{cartCount}</span></h1>
          <button type="button" onClick={clear} className="link min-h-9">Clear cart</button>
        </div>

        <div className="grid items-start gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0">
            <DiscountProgress percent={percent} isLoading={isLoading} hasItems className="mb-2" />
            <ul className="divide-y divide-gray-200 border-b border-gray-200">
              {cart.map((item) => {
                const path = `/product/${item.id.split(':')[0]}`;
                return (
                  <li key={item.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] gap-x-4 gap-y-3 py-5 sm:grid-cols-[6.5rem_minmax(0,1fr)_8.5rem_7rem_auto] sm:items-center sm:gap-x-5">
                    <Link to={path} tabIndex={-1} aria-hidden="true" className="row-span-2 aspect-square rounded-md bg-tile p-2 sm:row-span-1"><ProductImage src={item.image} /></Link>
                    <div className="min-w-0 leading-snug">
                      <Link to={path} className="line-clamp-3 text-[1.0625rem] font-medium underline-offset-4 [overflow-wrap:anywhere] hover:underline">{item.name}</Link>
                      <p className="mt-1 text-gray-600">₹{formatRupees(item.price)} each</p>
                    </div>
                    <button type="button" onClick={() => remove(item)} aria-label={`Remove ${item.name}`} className="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center self-start text-gray-600 hover:text-gray-900 sm:order-last sm:mt-0 sm:self-center">
                      <X className="h-5 w-5" />
                    </button>
                    <QuantityStepper size="sm" value={item.quantity} label={item.name} onChange={(quantity) => updateQuantity(item.id, quantity)} className="col-start-2 w-32 sm:col-start-auto sm:w-full" />
                    <p className="self-center text-right text-lg font-bold">₹{formatRupees(item.price * item.quantity)}</p>
                  </li>
                );
              })}
            </ul>
            <Link to="/shop" className="link mt-6 inline-block">Continue shopping</Link>
          </div>

          <aside aria-labelledby="cart-summary" className="rounded-md bg-gray-100 p-5 sm:p-6 lg:sticky lg:top-[9rem]">
            <h2 id="cart-summary" className="title mb-4 text-xl">Order total</h2>
            <OrderTotals totals={totals} updating={isLoading} />
            <Link to="/checkout" className="btn btn-signal mt-5 min-h-[3.25rem] w-full text-lg">Go to checkout</Link>
            <a href={whatsappLink(listMessage)} target="_blank" rel="noopener noreferrer" className="btn btn-line mt-2.5 w-full"><WhatsAppIcon />Ask about this cart</a>
          </aside>
        </div>
      </div>
    </PageShell>
  );
};

export default Cart;
