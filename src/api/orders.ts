/** The customer's cart discount, checkout and own orders. */
import type { CheckoutPayload } from '@/lib/checkout';
import { api } from './client';

export interface OrderItemRow {
  id: string;
  quantity: number;
  price: number | string;
  product_id?: string | null;
  variant_label?: string | null;
  product_name_snapshot?: string | null;
  product_image_snapshot?: string | null;
}

/** Breakdown and payment fields are missing on older orders, so they are optional. */
export interface OrderRow {
  id: string;
  created_at: string;
  status: string;
  total_amount: number | string;
  address?: string | null;
  inventory_issue?: boolean | null;
  payment_method?: string | null;
  payment_provider?: string | null;
  payment_status?: string | null;
  subtotal_amount?: number | string | null;
  discount_percent?: number | string | null;
  discount_amount?: number | string | null;
  shipping_amount?: number | string | null;
  order_items?: OrderItemRow[] | null;
}

export const fetchMyOrders = () => api<OrderRow[]>('/me/orders');
export const fetchMyOrder = (id: string) => api<OrderRow>(`/me/orders/${encodeURIComponent(id)}`);

export const fetchCartDiscount = async (items: { product_id: string; quantity: number }[]): Promise<number> =>
  (await api<{ percent: number }>('/cart/discount', { method: 'POST', body: { items } })).percent;

export const placeUpiOrder = (payload: CheckoutPayload) => api<{ dbOrderId: string }>('/checkout/upi', { method: 'POST', body: payload });

export interface RazorpayOrder { keyId: string; rzpOrderId: string; dbOrderId: string; amount: number; currency: string }
export const createRazorpayOrder = (payload: CheckoutPayload) => api<RazorpayOrder>('/checkout/razorpay', { method: 'POST', body: payload });
export const verifyRazorpayPayment = (payment: { order: string; razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
  api<{ verified: boolean; pending?: boolean }>('/checkout/razorpay/verify', { method: 'POST', body: payment });
