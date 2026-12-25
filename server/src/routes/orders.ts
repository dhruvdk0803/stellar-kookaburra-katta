import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { read, requireUser, type Routes } from '../context.ts';
import { one } from '../db.ts';
import { HttpError, notFound } from '../errors.ts';
import { parseCheckoutRequest } from '../orders/checkout.ts';
import { orderSummary } from '../orders/pricing.ts';
import * as orders from '../orders/service.ts';

const ORDER_ITEMS = `
  (SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'quantity', i.quantity, 'price', i.price, 'product_id', i.product_id, 'variant_label', i.variant_label,
    'product_name_snapshot', i.product_name_snapshot, 'product_image_snapshot', i.product_image_snapshot) ORDER BY i.product_name_snapshot, i.id), '[]')
   FROM order_items i WHERE i.order_id = o.id) AS order_items`;

const readCheckout = (request: FastifyRequest) => {
  const parsed = parseCheckoutRequest(request.body);
  if (!parsed.ok) throw new HttpError(parsed.status, parsed.error);
  return parsed;
};

export const orderRoutes: Routes = (app, context) => {
  const { db, catalog, razorpay } = context;
  const checkout = { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } };
  const notify = (request: FastifyRequest, id: string) => void orders.alertOwner(context, id, (message, error) => request.log.error({ err: error }, message));
  const gateway = () => {
    if (!razorpay) throw new HttpError(503, 'Online payment is not set up yet. Please choose UPI on Delivery.');
    return razorpay;
  };

  app.get('/me/orders', async (request) =>
    (await db.query(`SELECT o.*, ${ORDER_ITEMS} FROM orders o WHERE o.user_id = $1 ORDER BY o.created_at DESC, o.id DESC`, [requireUser(request).id])).rows);

  app.get('/me/orders/:id', async (request) => {
    const user = requireUser(request);
    const { id } = read(z.object({ id: z.uuid() }), request.params);
    const order = await one(db, `SELECT o.*, ${ORDER_ITEMS} FROM orders o WHERE o.id = $1 AND o.user_id = $2`, [id, user.id]);
    if (!order) throw notFound('This order');
    return order;
  });

  app.post('/cart/discount', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (request) => {
    const { items } = read(z.object({ items: z.array(z.unknown()).max(50) }), request.body);
    return { percent: await orders.cartDiscountPercent(db, items, request.user?.id ?? null) };
  });

  app.post('/checkout/upi', checkout, async (request, reply) => {
    const user = requireUser(request);
    const input = readCheckout(request);
    const priced = await orders.priceCheckout(db, input, user.id);
    const id = await orders.placeUpiOrder(db, input, priced, user.id);
    catalog.clear();
    notify(request, id);
    return reply.code(201).send({ dbOrderId: id, ...orderSummary(priced) });
  });

  app.post('/checkout/razorpay', checkout, async (request, reply) => {
    const user = requireUser(request);
    const pay = gateway();
    const input = readCheckout(request);
    const priced = await orders.priceCheckout(db, input, user.id);
    const summary = orderSummary(priced);
    const id = await db.tx((client) => orders.createPendingRazorpayOrder(client, input, priced, user.id));
    try {
      const created = await pay.createOrder({
        amount: priced.totalPaise,
        receipt: id,
        notes: { user_id: user.id, phone: input.phoneDigits, subtotal: summary.subtotal.toFixed(2), discount_percent: String(summary.discountPercent), discount_amount: summary.discountAmount.toFixed(2) },
      });
      // Saved before the browser hears of it: a payment is only ever accepted for this exact Razorpay order.
      await db.query('UPDATE orders SET payment_provider_order_id = $2, payment_status = $3 WHERE id = $1', [id, created.id, created.status || 'created']);
      return reply.code(201).send({ keyId: pay.keyId, rzpOrderId: created.id, dbOrderId: id, amount: priced.totalPaise, currency: 'INR', ...summary });
    } catch (error) {
      await db.query('DELETE FROM orders WHERE id = $1 AND payment_id IS NULL', [id]);
      throw error;
    }
  });

  app.post('/checkout/razorpay/verify', checkout, async (request, reply) => {
    const user = requireUser(request);
    const pay = gateway();
    const Field = z.string().min(1).max(200);
    const input = read(z.object({ order: z.uuid(), razorpay_order_id: Field, razorpay_payment_id: Field, razorpay_signature: Field }), request.body);
    const order = await orders.findPayableOrder(db, input.order);
    if (!order || order.user_id !== user.id) throw notFound('This order');
    if (order.payment_id) {
      if (order.payment_id !== input.razorpay_payment_id) throw new HttpError(409, 'This order is already paid.');
      return { verified: true, orderId: order.id, inventoryIssue: order.inventory_issue };
    }
    if (order.status !== 'pending') throw new HttpError(409, 'This order can’t be paid any more.');
    // The signature is checked against the order id we saved, never one sent by the browser.
    if (!order.payment_provider_order_id || order.payment_provider_order_id !== input.razorpay_order_id ||
      !pay.isPaymentSigned(order.payment_provider_order_id, input.razorpay_payment_id, input.razorpay_signature)) {
      throw new HttpError(400, 'This payment could not be verified.');
    }
    const [gatewayOrder, payment] = await Promise.all([pay.getOrder(order.payment_provider_order_id), pay.getPayment(input.razorpay_payment_id)]);
    if (!orders.paymentMatchesOrder(order, gatewayOrder, payment)) throw new HttpError(409, 'The payment doesn’t match this order.');
    if (payment.status !== 'captured' || gatewayOrder.status !== 'paid') {
      if (payment.status === 'authorized' || payment.status === 'captured') return reply.code(202).send({ verified: false, pending: true, orderId: order.id });
      throw new HttpError(409, 'The payment has not gone through.');
    }
    const inventoryIssue = await orders.confirmPayment(context, order, payment.id);
    catalog.clear();
    notify(request, order.id);
    return { verified: true, orderId: order.id, inventoryIssue };
  });
};

/** Confirms payments whose customer closed the page before coming back to the shop. */
export const webhookRoutes: Routes = (app, context) => {
  const { db, catalog, razorpay } = context;
  // The signature covers the exact bytes Razorpay sent, so the body is kept unparsed.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_request, body, done) => done(null, body));

  app.post('/webhooks/razorpay', { config: { rateLimit: false } }, async (request) => {
    if (!razorpay) throw new HttpError(503, 'Razorpay is not set up.');
    const raw = request.body as Buffer;
    const signature = request.headers['x-razorpay-signature'];
    if (!Buffer.isBuffer(raw) || !razorpay.isWebhookSigned(raw, typeof signature === 'string' ? signature : undefined)) throw new HttpError(401, 'Invalid signature.');

    const event = JSON.parse(raw.toString('utf8'));
    const paymentId = event?.payload?.payment?.entity?.id;
    const gatewayOrderId = event?.payload?.payment?.entity?.order_id ?? event?.payload?.order?.entity?.id;
    if (!['payment.captured', 'order.paid'].includes(event?.event) || typeof paymentId !== 'string' || typeof gatewayOrderId !== 'string') return { received: true, ignored: true };

    const [gatewayOrder, payment] = await Promise.all([razorpay.getOrder(gatewayOrderId), razorpay.getPayment(paymentId)]);
    // Any error answer makes Razorpay send the same event again later.
    if (payment.status !== 'captured' || gatewayOrder.status !== 'paid') throw new HttpError(503, 'The payment is not ready yet.');
    const order = z.uuid().safeParse(gatewayOrder.receipt).success ? await orders.findPayableOrder(db, gatewayOrder.receipt) : undefined;
    if (!order) return { received: true, ignored: true };
    if (!orders.paymentMatchesOrder(order, gatewayOrder, payment)) throw new HttpError(400, 'The payment doesn’t match the order.');
    if (order.payment_id) return { received: true, confirmed: order.payment_id === payment.id };
    if (order.status !== 'pending') return { received: true, ignored: true };
    const inventoryIssue = await orders.confirmPayment(context, order, payment.id);
    catalog.clear();
    void orders.alertOwner(context, order.id, (message, error) => request.log.error({ err: error }, message));
    return { received: true, confirmed: true, inventoryIssue };
  });
};
