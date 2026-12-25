import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Loader2, X } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { fetchMyOrder } from '@/api/orders';
import { useCart } from '@/contexts/CartContext';
import { formatRupees } from '@/lib/money';
import { isUpiOnDeliveryOrder, UPI_ON_DELIVERY_DESCRIPTION } from '@/lib/paymentMethods';
import { whatsappLink } from '@/lib/site';

type Status = 'checking' | 'success' | 'failed' | 'pending' | 'unconfirmed' | 'upi_placed' | 'upi_cancelled';

interface UpiOrderDetails {
  id: string;
  total: number | null;
  address: string | null;
}

const Mark = ({ tone, children }: { tone: 'good' | 'bad' | 'wait'; children: ReactNode }) => (
  <span aria-hidden="true" className={`flex h-14 w-14 items-center justify-center rounded-md ${tone === 'good' ? 'bg-signal text-gray-900' : tone === 'bad' ? 'bg-destructive text-white' : 'bg-gray-100 text-gray-900'}`}>{children}</span>
);

const PaymentStatus = () => {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order');
  const { clearCart } = useCart();
  const [status, setStatus] = useState<Status>('checking');
  const [inventoryIssue, setInventoryIssue] = useState(false);
  const [upiOrder, setUpiOrder] = useState<UpiOrderDetails | null>(null);
  const upiCartClearedRef = useRef(false);

  useEffect(() => {
    if (!orderId) {
      setStatus('unconfirmed');
      return;
    }
    setStatus('checking');
    setInventoryIssue(false);
    setUpiOrder(null);
    let cancelled = false;
    let timer: number | undefined;

    let attempts = 0;
    // The payment is normally confirmed before this page opens. Ask a few more
    // times in case the bank or Razorpay's message is slower than the customer.
    const maxAttempts = 20;

    const check = async (): Promise<void> => {
      attempts += 1;
      const retry = () => {
        if (cancelled) return;
        if (attempts < maxAttempts) {
          setStatus('pending');
          timer = window.setTimeout(check, 3000);
        } else {
          setStatus('unconfirmed');
        }
      };

      try {
        const data = await fetchMyOrder(orderId);
        if (cancelled) return;

        // UPI on Delivery: nothing to poll. The order is placed (payment is
        // collected at delivery), so confirm it straight away.
        if (data && isUpiOnDeliveryOrder(data)) {
          const total = Number(data.total_amount);
          setUpiOrder({
            id: String(data.id ?? orderId),
            total: Number.isFinite(total) ? total : null,
            address: typeof data.address === 'string' && data.address.trim() ? data.address.trim() : null,
          });
          setInventoryIssue(data.inventory_issue === true);
          if (data.status === 'cancelled') {
            setStatus('upi_cancelled');
            return;
          }
          if (!upiCartClearedRef.current) {
            upiCartClearedRef.current = true;
            clearCart();
          }
          setStatus('upi_placed');
          return;
        }

        if (data?.payment_status === 'captured' && ['confirmed', 'processing', 'shipped', 'delivered'].includes(data.status)) {
          clearCart();
          setInventoryIssue(data.inventory_issue === true);
          setStatus('success');
          return;
        }
        if (data?.status === 'cancelled') {
          setStatus('failed');
          return;
        }
        retry();
      } catch {
        retry();
      }
    };

    check();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [orderId, clearCart]);

  const waiting = status === 'checking' || status === 'pending';
  const placed = status === 'success' || status === 'upi_placed';
  const shortId = (upiOrder?.id ?? orderId ?? '').slice(0, 8);
  const copy: Record<Status, { heading: string; text: string }> = {
    checking: { heading: 'Checking your payment…', text: 'This takes a few seconds. Please keep this page open.' },
    pending: { heading: 'Confirming with the bank…', text: 'This takes a few seconds. Please keep this page open.' },
    success: { heading: 'Payment received', text: 'Thank you. Your order is confirmed and we’ll be in touch about delivery.' },
    upi_placed: { heading: 'Order placed', text: `Thank you. We’ll be in touch about delivery. ${UPI_ON_DELIVERY_DESCRIPTION}` },
    upi_cancelled: { heading: 'This order was cancelled', text: 'Nothing was due for it. Message us with the order number if you have a question.' },
    failed: { heading: 'Payment wasn’t completed', text: 'This order was cancelled. If money left your account, message us with the order number before trying again.' },
    unconfirmed: { heading: 'We’re still checking this payment', text: 'Please look at your orders before paying again. If money left your account and the order isn’t confirmed, message us with the order number.' },
  };
  const { heading, text } = copy[status];

  return (
    <PageShell title={waiting ? 'Checking payment' : heading}>
      <div className="wrap max-w-3xl py-14 sm:py-20" aria-live="polite" aria-busy={waiting}>
        {waiting
          ? <Mark tone="wait"><Loader2 className="h-7 w-7 animate-spin" /></Mark>
          : placed
            ? <Mark tone="good"><Check className="h-8 w-8" strokeWidth={3} /></Mark>
            : status !== 'unconfirmed' && <Mark tone="bad"><X className="h-8 w-8" strokeWidth={3} /></Mark>}
        <h1 className="title mt-6 text-4xl sm:text-5xl">{heading}</h1>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-gray-700">{text}</p>
        {inventoryIssue && placed && (
          <p className="mt-5 max-w-xl rounded-md bg-gray-100 px-4 py-3">We’re checking stock for part of your order and will contact you with an update.</p>
        )}

        {!waiting && shortId && (
          <dl className="mt-8 max-w-xl border-t border-gray-200">
            <div className="flex justify-between gap-6 border-b border-gray-200 py-3"><dt className="text-gray-600">Order number</dt><dd className="font-semibold">{shortId}</dd></div>
            {upiOrder?.total != null && <div className="flex justify-between gap-6 border-b border-gray-200 py-3"><dt className="text-gray-600">Total</dt><dd className="font-semibold">₹{formatRupees(upiOrder.total, true)}</dd></div>}
            {upiOrder?.address && <div className="flex justify-between gap-6 border-b border-gray-200 py-3"><dt className="shrink-0 text-gray-600">Deliver to</dt><dd className="text-right font-semibold [overflow-wrap:anywhere]">{upiOrder.address}</dd></div>}
          </dl>
        )}

        {!waiting && (
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/account" className="btn btn-ink">See my orders</Link>
            {status === 'failed' && <Link to="/cart" className="btn btn-line">Back to cart</Link>}
            {placed
              ? <Link to="/shop" className="btn btn-line">Keep shopping</Link>
              : <a href={whatsappLink(`Hi Katta Interiors, I need help with order ${shortId}.`)} target="_blank" rel="noopener noreferrer" className="btn btn-line"><WhatsAppIcon />Get help</a>}
          </div>
        )}
      </div>
    </PageShell>
  );
};

export default PaymentStatus;
