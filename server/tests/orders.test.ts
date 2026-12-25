import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { settle, startShop, type Shop } from './helpers.ts';

let shop: Shop;
before(async () => { shop = await startShop(); });
after(() => shop.stop());

const pay = async (rzpOrderId: string, paymentId: string, status = 'captured') => {
  const order = shop.gateway.orders.get(rzpOrderId)!;
  if (status === 'captured') order.status = 'paid';
  shop.gateway.payments.set(paymentId, { id: paymentId, amount: order.amount, status, order_id: rzpOrderId });
};
const verifyBody = (order: { dbOrderId: string; rzpOrderId: string }, paymentId: string) => ({
  order: order.dbOrderId, razorpay_order_id: order.rzpOrderId, razorpay_payment_id: paymentId, razorpay_signature: shop.sign(`${order.rzpOrderId}|${paymentId}`, 'secret'),
});

test('UPI on Delivery takes stock once, and cancelling gives it back once', async () => {
  const customer = await shop.signedIn(), admin = await shop.signedIn('admin');
  const id = await shop.addProduct({ price: 249.5, stock: 5 });
  const placed = await customer.post('/api/checkout/upi', await shop.checkoutBody(customer, [{ product_id: id, quantity: 2, price: 249.5 }]));
  assert.equal(placed.status, 201);
  assert.equal(await shop.stockOf(id), 3);
  const mine = await customer.get(`/api/me/orders/${placed.data.dbOrderId}`);
  assert.equal(mine.data.total_amount, placed.data.total);
  assert.match(mine.data.order_items[0].product_name_snapshot, /^Ebco Hinge/);

  const status = (value: string) => admin.send('PATCH', `/api/admin/orders/${placed.data.dbOrderId}/status`, { status: value });
  assert.equal((await status('cancelled')).status, 200);
  assert.equal(await shop.stockOf(id), 5);
  const reopened = await status('confirmed');
  assert.equal(reopened.status, 400);
  assert.match(reopened.data.error, /cannot be reopened/);
  await status('cancelled');
  assert.equal(await shop.stockOf(id), 5);
});

test('a price, discount or total sent by the browser is never believed', async () => {
  const customer = await shop.signedIn();
  const id = await shop.addProduct({ price: 1000 });
  const body = await shop.checkoutBody(customer, [{ product_id: id, quantity: 1, price: 1000 }]);
  const cheap = await customer.post('/api/checkout/upi', { ...body, expected_total_paise: 100, discount_percent: 99, items: [{ product_id: id, quantity: 1, price: 1 }] });
  assert.equal(cheap.status, 409);
  assert.equal(cheap.data.serverTotalPaise, body.expected_total_paise);
  assert.equal(await shop.stockOf(id), 10);
});

test('options use their own price; hidden, sold-out and odd quantities are refused', async () => {
  const customer = await shop.signedIn();
  const sized = await shop.addProduct({ price: 50, variants: [{ label: 'Small', price: 50 }, { label: 'Large', price: 80 }] });
  const order = await customer.post('/api/checkout/upi', await shop.checkoutBody(customer, [{ product_id: `${sized}:v1`, quantity: 1, price: 80 }]));
  assert.equal(order.data.subtotal, 80);
  const items = (await customer.get(`/api/me/orders/${order.data.dbOrderId}`)).data.order_items;
  assert.equal(items[0].variant_label, 'Large');
  const hidden = await shop.addProduct({ is_active: false }), low = await shop.addProduct({ stock: 1 });
  for (const [item, status] of [[{ product_id: hidden, quantity: 1 }, 400], [{ product_id: low, quantity: 2 }, 409], [{ product_id: low, quantity: 0 }, 400], [{ product_id: low, quantity: 1.5 }, 400], [{ product_id: `${sized}:v9`, quantity: 1 }, 400]] as const) {
    assert.equal((await customer.post('/api/checkout/upi', { ...(await shop.checkoutBody(customer, [{ ...item, price: 100 }])) })).status, status, JSON.stringify(item));
  }
});

test('ten people buying the last three get exactly three, with no negative stock', async () => {
  const id = await shop.addProduct({ stock: 3 }), other = await shop.addProduct({ stock: 100 });
  const people = await Promise.all(Array.from({ length: 10 }, () => shop.signedIn()));
  // Half list the products the other way round, which would deadlock without ordered locks.
  const bodies = await Promise.all(people.map((person, index) => {
    const lines = [{ product_id: id, quantity: 1, price: 100 }, { product_id: other, quantity: 1, price: 100 }];
    return shop.checkoutBody(person, index % 2 ? lines.reverse() : lines);
  }));
  const results = await Promise.all(people.map((person, index) => person.post('/api/checkout/upi', bodies[index])));
  assert.deepEqual(results.map((result) => result.status).sort(), [...Array(3).fill(201), ...Array(7).fill(409)]);
  assert.equal(await shop.stockOf(id), 0);
  assert.equal(await shop.stockOf(other), 97);
});

test('a customer can hold three unconfirmed UPI orders, even when pressing fast', async () => {
  const customer = await shop.signedIn();
  const id = await shop.addProduct({ stock: 50 });
  const body = await shop.checkoutBody(customer, [{ product_id: id, quantity: 1, price: 100 }]);
  const results = await Promise.all(Array.from({ length: 6 }, () => customer.post('/api/checkout/upi', body)));
  assert.equal(results.filter((result) => result.status === 201).length, 3);
  assert.match(results.find((result) => result.status === 409)!.data.error, /already have 3/);
  assert.equal(await shop.stockOf(id), 47);
});

test('Razorpay: stock moves only when the payment is confirmed, and only once', async () => {
  const customer = await shop.signedIn();
  const id = await shop.addProduct({ stock: 4 });
  const created = await customer.post('/api/checkout/razorpay', await shop.checkoutBody(customer, [{ product_id: id, quantity: 2, price: 100 }]));
  assert.equal(created.status, 201);
  assert.equal(await shop.stockOf(id), 4);
  await pay(created.data.rzpOrderId, 'pay_ok1');
  const before = shop.alerts.length;
  // The customer's page, a double press and the webhook all arrive together.
  const event = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_ok1', order_id: created.data.rzpOrderId } } } });
  const webhook = () => shop.app.inject({ method: 'POST', url: '/api/webhooks/razorpay', headers: { 'content-type': 'application/json', 'x-razorpay-signature': shop.sign(event, 'webhook') }, payload: event });
  const body = verifyBody(created.data, 'pay_ok1');
  const [first, second, hook] = await Promise.all([customer.post('/api/checkout/razorpay/verify', body), customer.post('/api/checkout/razorpay/verify', body), webhook()]);
  assert.deepEqual([first.data.verified, second.data.verified, hook.statusCode], [true, true, 200]);
  assert.equal(await shop.stockOf(id), 2);
  await settle(() => shop.alerts.length > before);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(shop.alerts.length, before + 1);
  assert.match(shop.alerts.at(-1)![1]!, /Paid online/);
});

test('Razorpay: forged, mismatched, unpaid and other people’s payments are refused', async () => {
  const customer = await shop.signedIn(), stranger = await shop.signedIn();
  const id = await shop.addProduct({ stock: 9 });
  const start = async () => (await customer.post('/api/checkout/razorpay', await shop.checkoutBody(customer, [{ product_id: id, quantity: 1, price: 100 }]))).data;
  const order = await start(), cheaper = await start();
  const verify = (client: typeof customer, body: object) => client.post('/api/checkout/razorpay/verify', body);

  await pay(order.rzpOrderId, 'pay_real');
  assert.equal((await verify(customer, { ...verifyBody(order, 'pay_real'), razorpay_signature: 'f'.repeat(64) })).status, 400);
  assert.equal((await verify(stranger, verifyBody(order, 'pay_real'))).status, 404);
  // A real payment for one order can't be replayed on another.
  assert.equal((await verify(customer, { ...verifyBody(order, 'pay_real'), order: cheaper.dbOrderId })).status, 400);
  shop.gateway.payments.set('pay_small', { id: 'pay_small', amount: 100, status: 'captured', order_id: cheaper.rzpOrderId });
  shop.gateway.orders.get(cheaper.rzpOrderId)!.status = 'paid';
  assert.equal((await verify(customer, verifyBody(cheaper, 'pay_small'))).status, 409);

  const waiting = await start();
  await pay(waiting.rzpOrderId, 'pay_wait', 'authorized');
  assert.deepEqual([(await verify(customer, verifyBody(waiting, 'pay_wait'))).status, await shop.stockOf(id)], [202, 9]);
  const admin = await shop.signedIn('admin');
  assert.equal((await admin.send('PATCH', `/api/admin/orders/${waiting.dbOrderId}/status`, { status: 'shipped' })).status, 400);
  assert.equal((await admin.send('PATCH', `/api/admin/orders/${waiting.dbOrderId}/status`, { status: 'cancelled' })).status, 400);
  const badHook = await shop.app.inject({ method: 'POST', url: '/api/webhooks/razorpay', headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'nope' }, payload: '{}' });
  assert.equal(badHook.statusCode, 401);
});

test('Razorpay: paid but sold out keeps the order and flags it', async () => {
  const customer = await shop.signedIn();
  const id = await shop.addProduct({ stock: 1 });
  const { data } = await customer.post('/api/checkout/razorpay', await shop.checkoutBody(customer, [{ product_id: id, quantity: 1, price: 100 }]));
  await shop.db.query('UPDATE products SET stock = 0 WHERE id = $1', [id]);
  await pay(data.rzpOrderId, 'pay_late');
  const result = await customer.post('/api/checkout/razorpay/verify', verifyBody(data, 'pay_late'));
  assert.deepEqual([result.data.verified, result.data.inventoryIssue, await shop.stockOf(id)], [true, true, 0]);
});

test('Razorpay being down leaves no half-made order behind', async () => {
  const customer = await shop.signedIn();
  const id = await shop.addProduct();
  const body = await shop.checkoutBody(customer, [{ product_id: id, quantity: 1, price: 100 }]);
  shop.gateway.failNext = true;
  assert.equal((await customer.post('/api/checkout/razorpay', body)).status, 500);
  assert.deepEqual((await customer.get('/api/me/orders')).data, []);
});

test('a failed WhatsApp alert never affects the order and can be sent again', async () => {
  const customer = await shop.signedIn();
  const id = await shop.addProduct();
  shop.gateway.alertFails = true;
  const { status, data } = await customer.post('/api/checkout/upi', await shop.checkoutBody(customer, [{ product_id: id, quantity: 1, price: 100 }]));
  await new Promise((resolve) => setTimeout(resolve, 150));
  shop.gateway.alertFails = false;
  assert.equal(status, 201);
  assert.equal((await shop.db.query('SELECT owner_notified_at FROM orders WHERE id = $1', [data.dbOrderId])).rows[0]!.owner_notified_at, null);
});

test('the discount rises with every piece, stays in range and is personal', async () => {
  const guest = shop.browser(), customer = await shop.signedIn();
  const id = await shop.addProduct();
  const percent = async (client: typeof guest, quantity: number) => (await client.post('/api/cart/discount', { items: [{ product_id: id, quantity }] })).data.percent as number;
  const steps = [];
  for (const quantity of [1, 2, 3, 5, 8, 100]) steps.push(await percent(guest, quantity));
  steps.reduce((last, value) => { assert.ok(value > last && value <= 5, `${last} -> ${value}`); return value; }, 0.5);
  assert.equal(await percent(guest, 3), steps[2]);
  assert.notEqual(await percent(customer, 3), steps[2]);
  await shop.db.query('UPDATE discount_settings SET enabled = false');
  assert.equal(await percent(guest, 3), 0);
  await shop.db.query('UPDATE discount_settings SET enabled = true');
});

test('orders are private and need a sign-in', async () => {
  const owner = await shop.signedIn(), stranger = await shop.signedIn(), guest = shop.browser();
  const id = await shop.addProduct();
  const body = await shop.checkoutBody(owner, [{ product_id: id, quantity: 1, price: 100 }]);
  assert.equal((await guest.post('/api/checkout/upi', body)).status, 401);
  const { data } = await owner.post('/api/checkout/upi', body);
  assert.equal((await stranger.get(`/api/me/orders/${data.dbOrderId}`)).status, 404);
  assert.equal((await guest.get('/api/me/orders')).status, 401);
});
