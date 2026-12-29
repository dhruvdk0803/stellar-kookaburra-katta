import React, { useEffect, useRef, useState } from 'react';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/api/client';
import { createRazorpayOrder, placeUpiOrder, verifyRazorpayPayment } from '@/api/orders';
import PageShell from '@/components/layout/PageShell';
import ProductImage from '@/components/product/ProductImage';
import LocationPicker from '@/components/LocationPicker';
import DiscountProgress from '@/components/checkout/DiscountProgress';
import OrderTotals from '@/components/checkout/OrderTotals';
import PaymentMethodSelector from '@/components/checkout/PaymentMethodSelector';
import { Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { clearCheckoutDraft, loadCheckoutDraft, saveCheckoutDraft } from '@/lib/checkoutDraft';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { formatRupees } from '@/lib/money';
import { calculateOrderTotals } from '@/lib/discounts';
import {
  ADDRESS_FIELD_MAX_LENGTH,
  buildCheckoutPayload,
  buildShippingAddress,
  classifyCheckoutFailure,
  getCartSubtotal,
  isValidPin,
  STALE_TOTAL_TOAST,
  validateCheckoutForm,
  type CheckoutFailure,
  type CheckoutFormFields,
  type CheckoutPayload,
} from '@/lib/checkout';
import type { DeliveryLocation } from '@/lib/location';
import type { PaymentMethod } from '@/lib/paymentMethods';
import { CART_DISCOUNT_QUERY_KEY, useCartDiscount } from '@/hooks/useCartDiscount';

declare global {
  interface RazorpayPaymentResponse {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }

  interface RazorpayOptions {
    key: string;
    amount: number;
    currency: string;
    name: string;
    description: string;
    order_id: string;
    handler: (response: RazorpayPaymentResponse) => void | Promise<void>;
    modal?: { ondismiss?: () => void };
    prefill?: { name?: string; contact?: string };
    notes?: Record<string, string>;
    theme?: { color: string };
  }

  interface RazorpayInstance {
    open: () => void;
    on: (event: 'payment.failed', callback: (response: { error?: { description?: string } }) => void) => void;
  }

  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

const ensureRazorpayScript = () => {
  if (window.Razorpay) return Promise.resolve();
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve();
      else {
        razorpayScriptPromise = null;
        script.remove();
        reject(new Error('The Razorpay payment form could not load. Please try again.'));
      }
    };
    script.onerror = () => {
      razorpayScriptPromise = null;
      script.remove();
      reject(new Error('The Razorpay payment form could not load. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
};

/** Tells a changed total (409 with serverTotalPaise) apart from every other problem. */
const describeFailure = (error: unknown, fallback: string): CheckoutFailure =>
  error instanceof ApiError
    ? classifyCheckoutFailure(error.status, error.body, error.message)
    : classifyCheckoutFailure(null, null, error instanceof Error && error.message ? error.message : fallback);

const UPI_ORDER_FALLBACK = 'Could not place your order. Please try again.';
const PAYMENT_FALLBACK = 'Failed to start payment. Please try again.';

interface FieldProps {
  id: string;
  label: string;
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
  after?: React.ReactNode;
}

// Module-level (not defined inside Checkout) so inputs keep focus across re-renders.
const Field = ({ id, label, optional = false, className, children, after }: FieldProps) => (
  <div className={cn('min-w-0', className)}>
    <label htmlFor={id} className="mb-1.5 block font-medium leading-snug">
      {label}
      {optional && <span className="font-normal text-gray-600"> (optional)</span>}
    </label>
    {children}
    {after}
  </div>
);

const Step = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => (
  <section aria-labelledby={id} className="border-t border-gray-200 py-8 first:border-t-0 first:pt-0">
    <h2 id={id} className="title mb-5 text-2xl">{title}</h2>
    {children}
  </section>
);

const Checkout = () => {
  const { cart, clearCart } = useCart();
  const { user, isLoading, onlinePayment } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [draft] = useState(loadCheckoutDraft);
  const [form, setForm] = useState<CheckoutFormFields>(draft.form);
  const [pinTouched, setPinTouched] = useState(false);
  const [location, setLocation] = useState<DeliveryLocation | null>(draft.location);
  const orderedRef = useRef(false);
  useEffect(() => { if (!orderedRef.current) saveCheckoutDraft({ form, location }); }, [form, location]);
  const [chosenMethod, setPaymentMethod] = useState<PaymentMethod>('razorpay');
  const paymentMethod: PaymentMethod = onlinePayment ? chosenMethod : 'upi_on_delivery';
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Synchronous guard: a fast double click can fire twice before React re-renders the disabled button.
  const submittingRef = useRef(false);

  // The server decides the random discount percent for this exact cart; the
  // rupee maths mirrors the server (whole paise, free shipping) and the edge
  // function recomputes everything, rejecting a mismatch with HTTP 409.
  const { percent: discountPercent, isLoading: discountLoading } = useCartDiscount(cart);
  const subtotal = getCartSubtotal(cart);
  const totals = calculateOrderTotals(subtotal, discountPercent);
  const isUpiOnDelivery = paymentMethod === 'upi_on_delivery';
  const pinInvalid = pinTouched && form.pin !== '' && !isValidPin(form.pin);

  const setField = (field: keyof CheckoutFormFields) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const unlockSubmit = () => {
    submittingRef.current = false;
    setIsSubmitting(false);
  };

  const handleStaleTotal = () => {
    toast.error(STALE_TOTAL_TOAST);
    // Refetch the discount so the summary (and the next attempt) shows the server's figures.
    void queryClient.invalidateQueries({ queryKey: CART_DISCOUNT_QUERY_KEY });
  };

  /** Returns true once the Razorpay window owns the flow (it unlocks the button itself on dismiss/failure). */
  const startRazorpayPayment = async (payload: CheckoutPayload): Promise<boolean> => {
    await ensureRazorpayScript();
    // The server works out the total from its own prices, saves the pending order
    // and returns what the payment window needs.
    const order = await createRazorpayOrder(payload);
    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: 'Katta Interiors',
      description: 'Order payment',
      order_id: order.rzpOrderId,
      handler: async (response) => {
        orderedRef.current = true;
        clearCheckoutDraft();
        // Razorpay calls this only after the customer has paid. Whatever the check
        // says, go to the status page: it keeps asking the server, Razorpay's own
        // message can still confirm the order, and no Pay button is left to press twice.
        try {
          await verifyRazorpayPayment({
            order: order.dbOrderId,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
        } catch (error) {
          console.error('The payment could not be checked yet:', error);
        }
        window.location.href = `/payment-status?order=${order.dbOrderId}`;
      },
      modal: {
        ondismiss: unlockSubmit,
      },
      prefill: {
        name: form.name.trim(),
        contact: payload.phone,
      },
      notes: {
        address: payload.address,
      },
      theme: { color: '#141412' },
    });
    rzp.on('payment.failed', (response) => {
      toast.error(response.error?.description || 'Payment was not completed. Please try again.');
      unlockSubmit();
    });
    rzp.open();
    return true;
  };

  /** Returns true once the order is placed and we are leaving the page. */
  const placeUpiOnDeliveryOrder = async (payload: CheckoutPayload): Promise<boolean> => {
    const { dbOrderId } = await placeUpiOrder(payload);
    // An earlier warning must not sit on top of the confirmation page.
    toast.dismiss();
    // No payment page will clear the cart for a UPI on Delivery order, so do it here.
    clearCart();
    orderedRef.current = true;
    clearCheckoutDraft();
    navigate(`/payment-status?order=${encodeURIComponent(dbOrderId)}`, { replace: true });
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!user) {
      toast.error('You must be logged in to place an order.');
      return;
    }
    if (cart.length === 0) {
      toast.error('Your cart is empty.');
      return;
    }
    if (discountLoading) return;

    const problem = validateCheckoutForm(form);
    if (problem) {
      if (!isValidPin(form.pin)) setPinTouched(true);
      toast.error(problem);
      return;
    }

    const payload = buildCheckoutPayload({
      cart,
      expectedTotalPaise: totals.totalPaise,
      address: buildShippingAddress(form),
      phone: form.phone,
      location,
    });

    submittingRef.current = true;
    setIsSubmitting(true);
    let keepLocked = false;
    try {
      keepLocked = isUpiOnDelivery
        ? await placeUpiOnDeliveryOrder(payload)
        : await startRazorpayPayment(payload);
    } catch (error: unknown) {
      const failure = describeFailure(error, isUpiOnDelivery ? UPI_ORDER_FALLBACK : PAYMENT_FALLBACK);
      if (failure.kind === 'stale_total') handleStaleTotal();
      else toast.error(failure.message);
    } finally {
      if (!keepLocked) unlockSubmit();
    }
  };

  if (isLoading) {
    return (
      <PageShell title="Checkout">
        <div className="wrap grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_24rem]" aria-busy="true" aria-label="Loading checkout">
          <div className="space-y-4">{[0, 1, 2, 3, 4].map((row) => <div key={row} className="shimmer h-14" />)}</div>
          <div className="shimmer h-72" />
        </div>
      </PageShell>
    );
  }

  if (cart.length === 0 && !isSubmitting) {
    return (
      <PageShell title="Checkout">
        <div className="wrap py-20">
          <h1 className="title text-4xl">Your cart is empty</h1>
          <p className="mt-3 text-lg text-gray-700">Add something to it first, then come back to check out.</p>
          <Link to="/shop" className="btn btn-ink mt-6">Browse the shop</Link>
        </div>
      </PageShell>
    );
  }

  if (!user) {
    return (
      <PageShell title="Checkout">
        <div className="wrap py-16 sm:py-20">
          <h1 className="title text-4xl">Sign in to place your order</h1>
          <p className="mt-3 max-w-md text-lg text-gray-700">Your cart is saved. An account lets you see your order status and past orders.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/login?next=/checkout" className="btn btn-ink">Sign in</Link>
            <Link to="/register?next=/checkout" className="btn btn-line">Create an account</Link>
          </div>
        </div>
      </PageShell>
    );
  }

  const totalLabel = `₹${formatRupees(totals.total, true)}`;
  const text = (field: keyof CheckoutFormFields, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input value={form[field]} onChange={setField(field)} disabled={isSubmitting} required className="field" {...extra} />
  );

  return (
    <PageShell title="Checkout">
      <form onSubmit={handleSubmit} className="wrap pb-16 pt-7 sm:pt-10">
        <h1 className="title mb-8 text-[2rem] sm:text-[2.75rem]">Checkout</h1>
        <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_25rem]">
          <div className="min-w-0">
            <Step id="checkout-contact" title="Who is receiving it?">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="checkout-name" label="Full name">
                  {text('name', { id: 'checkout-name', autoComplete: 'name', maxLength: ADDRESS_FIELD_MAX_LENGTH.name })}
                </Field>
                <Field id="checkout-phone" label="Mobile number">
                  {text('phone', { id: 'checkout-phone', type: 'tel', inputMode: 'tel', autoComplete: 'tel', maxLength: 16, placeholder: '10 digits' })}
                </Field>
              </div>
            </Step>

            <Step id="checkout-address" title="Where should it go?">
              <div className="grid gap-4 sm:grid-cols-6">
                <Field id="checkout-house" label="House, flat or shop number" className="sm:col-span-3">
                  {text('houseNo', { id: 'checkout-house', autoComplete: 'address-line1', maxLength: ADDRESS_FIELD_MAX_LENGTH.houseNo })}
                </Field>
                <Field id="checkout-street" label="Street or area" className="sm:col-span-3">
                  {text('street', { id: 'checkout-street', autoComplete: 'address-line2', maxLength: ADDRESS_FIELD_MAX_LENGTH.street })}
                </Field>
                <Field id="checkout-landmark" label="Landmark" optional className="sm:col-span-6">
                  {text('landmark', { id: 'checkout-landmark', autoComplete: 'off', required: false, maxLength: ADDRESS_FIELD_MAX_LENGTH.landmark, placeholder: 'Opposite City Mall' })}
                </Field>
                <Field id="checkout-city" label="City" className="sm:col-span-2">
                  {text('city', { id: 'checkout-city', autoComplete: 'address-level2', maxLength: ADDRESS_FIELD_MAX_LENGTH.city })}
                </Field>
                <Field id="checkout-state" label="State" className="sm:col-span-2">
                  {text('state', { id: 'checkout-state', autoComplete: 'address-level1', maxLength: ADDRESS_FIELD_MAX_LENGTH.state })}
                </Field>
                <Field
                  id="checkout-pin"
                  label="PIN code"
                  className="sm:col-span-2"
                  after={pinInvalid && <p id="checkout-pin-error" className="mt-1.5 text-sm font-medium text-destructive">Enter the 6-digit PIN code.</p>}
                >
                  {text('pin', {
                    id: 'checkout-pin',
                    inputMode: 'numeric',
                    autoComplete: 'postal-code',
                    pattern: '\\d{6}',
                    title: '6-digit PIN code',
                    maxLength: 6,
                    onChange: (e) => {
                      const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setForm((prev) => ({ ...prev, pin }));
                    },
                    onBlur: () => setPinTouched(true),
                    'aria-invalid': pinInvalid || undefined,
                    'aria-describedby': pinInvalid ? 'checkout-pin-error' : undefined,
                  })}
                </Field>
              </div>
              {/* Optional map pin: never blocks checkout (denied/unavailable location just leaves it unset). */}
              <LocationPicker value={location} onChange={setLocation} disabled={isSubmitting} className="mt-7" />
            </Step>

            <Step id="checkout-payment" title="How will you pay?">
              <PaymentMethodSelector value={paymentMethod} onChange={setPaymentMethod} disabled={isSubmitting} labelledBy="checkout-payment" available={onlinePayment ? ['razorpay', 'upi_on_delivery'] : ['upi_on_delivery']} />
              <p className="mt-3 text-gray-600">
                {isUpiOnDelivery
                  ? 'Nothing is charged now. You pay the full amount by UPI when the order arrives.'
                  : 'A secure Razorpay window opens when you press Pay.'}
              </p>
            </Step>
          </div>

          <aside aria-labelledby="checkout-summary" className="rounded-md bg-gray-100 p-5 sm:p-6 lg:sticky lg:top-[9rem]">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="checkout-summary" className="title text-xl">Your order</h2>
              <Link to="/cart" className="link">Edit cart</Link>
            </div>
            <ul className="thin-scrollbar mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
              {cart.map((item) => (
                <li key={item.id} className="flex items-center gap-3 leading-snug">
                  <span className="h-14 w-14 shrink-0 rounded bg-white p-1.5"><ProductImage src={item.image} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 [overflow-wrap:anywhere]">{item.name}</span>
                    <span className="text-sm text-gray-600">Qty {item.quantity}</span>
                  </span>
                  <span className="shrink-0 font-semibold">₹{formatRupees(item.price * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <OrderTotals totals={totals} updating={discountLoading} className="mt-5 border-t border-gray-300 pt-5" />
            <DiscountProgress variant="inline" percent={discountPercent} isLoading={discountLoading} hasItems={cart.length > 0} className="mt-4" />
            <button
              type="submit"
              disabled={isSubmitting || cart.length === 0 || discountLoading}
              aria-busy={isSubmitting || discountLoading}
              className="btn btn-signal mt-5 min-h-[3.25rem] w-full text-lg"
            >
              {(isSubmitting || discountLoading) && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
              {isSubmitting
                ? isUpiOnDelivery ? 'Placing your order…' : 'Opening payment…'
                : discountLoading ? 'Updating total…'
                  : isUpiOnDelivery ? `Place order, ${totalLabel}` : `Pay ${totalLabel}`}
            </button>
            <p className="mt-3 text-sm text-gray-600">By ordering you agree to our <Link to="/terms-of-service" className="underline underline-offset-2">terms</Link> and <Link to="/returns" className="underline underline-offset-2">returns policy</Link>.</p>
          </aside>
        </div>
      </form>
    </PageShell>
  );
};

export default Checkout;
