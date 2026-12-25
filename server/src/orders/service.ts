import type { Context } from '../context.ts';
import { one, type Queryable } from '../db.ts';
import { HttpError } from '../errors.ts';
import type { GatewayOrder, GatewayPayment } from '../services.ts';
import type { CheckoutRequest } from './checkout.ts';
import { buildOrderAlertParams, type OrderAlertItem, type OrderAlertOrder } from './orderAlert.ts';
import { matchesExpectedTotal, normalizeDiscountPercent, orderSummary, parseCartItems, priceCart, type PricedCart, type ProductRow, staleTotalBody } from './pricing.ts';

/** Pieces in the cart, counting only well-formed lines. */
export const countPieces = (items: unknown): number => {
  const cart = parseCartItems(items);
  if (!cart.ok) return 0;
  return cart.lines.reduce((sum, line) => {
    const quantity = Number(line.quantity);
    return Number.isInteger(quantity) && quantity >= 1 && quantity <= 100 ? sum + quantity : sum;
  }, 0);
};

export const cartDiscountPercent = async (db: Queryable, items: unknown, userId: string | null): Promise<number> =>
  (await one<{ percent: number }>(db, 'SELECT get_cart_discount_percent($1, $2) AS percent', [countPieces(items), userId]))!.percent;

/** Prices the cart from the database and stops when the customer saw a different total. */
export const priceCheckout = async (db: Queryable, request: CheckoutRequest, userId: string): Promise<PricedCart> => {
  const [products, percent] = await Promise.all([
    db.query<ProductRow>('SELECT id, price, variants, is_active, stock FROM products WHERE id = ANY($1::uuid[])', [request.productIds]),
    cartDiscountPercent(db, request.items, userId),
  ]);
  const priced = priceCart({ items: request.items, products: products.rows, discountPercent: normalizeDiscountPercent(percent) });
  if (!priced.ok) throw new HttpError(priced.status, priced.error);
  if (!matchesExpectedTotal(request.expectedTotalPaise, priced)) {
    const { error, ...rest } = staleTotalBody(priced);
    throw new HttpError(409, error, rest);
  }
  return priced;
};

export const placeUpiOrder = async (db: Queryable, request: CheckoutRequest, priced: PricedCart, userId: string): Promise<string> => {
  const sum = orderSummary(priced);
  return (await one(db, 'SELECT place_upi_on_delivery_order($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) AS id', [
    userId, request.address, request.phoneDigits, JSON.stringify(priced.orderItems), sum.subtotal, sum.discountPercent, sum.discountAmount,
    sum.shipping, sum.total, request.location.latitude, request.location.longitude, request.location.label,
  ]))!.id;
};

export const createPendingRazorpayOrder = async (client: Queryable, request: CheckoutRequest, priced: PricedCart, userId: string): Promise<string> => {
  const sum = orderSummary(priced);
  const { id } = (await one(client,
    `INSERT INTO orders (user_id, total_amount, subtotal_amount, discount_percent, discount_amount, shipping_amount, address, contact_phone,
       delivery_latitude, delivery_longitude, delivery_location_label, payment_provider, payment_method, payment_status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'razorpay','razorpay','created') RETURNING id`,
    [userId, sum.total, sum.subtotal, sum.discountPercent, sum.discountAmount, sum.shipping, request.address, request.phoneDigits,
      request.location.latitude, request.location.longitude, request.location.label]))!;
  await client.query(
    `INSERT INTO order_items (order_id, product_id, quantity, price, variant_label)
     SELECT $1, (item->>'product_id')::uuid, (item->>'quantity')::integer, (item->>'price')::numeric, item->>'variant_label' FROM jsonb_array_elements($2::jsonb) AS item`,
    [id, JSON.stringify(priced.orderItems)]);
  return id;
};

export interface PayableOrder { id: string; user_id: string; total_amount: number; status: string; payment_provider: string | null; payment_provider_order_id: string | null; payment_id: string | null; inventory_issue: boolean }
export const findPayableOrder = (db: Queryable, id: string) =>
  one<PayableOrder>(db, 'SELECT id, user_id, total_amount, status, payment_provider, payment_provider_order_id, payment_id, inventory_issue FROM orders WHERE id = $1', [id]);

/** The order, Razorpay's order and Razorpay's payment must all describe the same purchase and amount. */
export const paymentMatchesOrder = (order: PayableOrder, gatewayOrder: GatewayOrder, payment: GatewayPayment): boolean => {
  const expected = Math.round(order.total_amount * 100);
  return order.payment_provider === 'razorpay' && order.payment_provider_order_id !== null &&
    gatewayOrder.id === order.payment_provider_order_id && gatewayOrder.receipt === order.id && gatewayOrder.amount === expected &&
    payment.order_id === order.payment_provider_order_id && payment.amount === expected;
};

export const confirmPayment = async ({ db }: Context, order: PayableOrder, paymentId: string): Promise<boolean> =>
  (await one(db, 'SELECT confirm_razorpay_payment($1, $2, $3) AS shortfall', [order.id, order.payment_provider_order_id, paymentId]))!.shortfall;

/**
 * Tells the owner about an order, once. The order is claimed first, so the
 * customer's confirmation and Razorpay's webhook arriving together still send
 * one message. A failed send gives the claim back and never affects the order.
 */
export const alertOwner = async ({ db, ownerAlert }: Pick<Context, 'db' | 'ownerAlert'>, orderId: string, log: (message: string, error?: unknown) => void): Promise<void> => {
  if (!ownerAlert) return;
  try {
    const order = await one<OrderAlertOrder & { user_id: string }>(db, 'UPDATE orders SET owner_notified_at = now() WHERE id = $1 AND owner_notified_at IS NULL RETURNING *', [orderId]);
    if (!order) return;
    try {
      const [items, customer] = await Promise.all([
        db.query<OrderAlertItem & Record<string, unknown>>('SELECT product_name_snapshot, variant_label, quantity, price FROM order_items WHERE order_id = $1', [orderId]),
        one(db, 'SELECT name FROM users WHERE id = $1', [order.user_id]),
      ]);
      await ownerAlert(buildOrderAlertParams(order, items.rows, customer?.name ?? ''));
    } catch (error) {
      await db.query('UPDATE orders SET owner_notified_at = NULL WHERE id = $1', [orderId]);
      throw error;
    }
  } catch (error) {
    log(`Owner alert for order ${orderId} was not sent`, error);
  }
};
