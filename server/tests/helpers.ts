// Every test file works in its own empty section (schema) of the test database.
// Whole databases would be cleaner still, but creating and dropping one makes
// PostgreSQL flush everything to disk, which takes minutes on a hard drive.
import { createHmac, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { buildApp } from '../src/app.ts';
import { createCatalogCache } from '../src/catalog.ts';
import { loadConfig } from '../src/config.ts';
import type { Context } from '../src/context.ts';
import { createDb } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';
import { hashPassword } from '../src/passwords.ts';
import type { GatewayOrder, GatewayPayment, Mail } from '../src/services.ts';

try { process.loadEnvFile(path.resolve(import.meta.dirname, '../.env')); } catch { /* CI sets the variables itself */ }
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('TEST_DATABASE_URL is missing. See server/.env.example.');

export const ORIGIN = 'http://localhost:8080';
export const PASSWORD = 'correct horse battery';
// Cheap settings, so tests don't spend their time hashing.
const PASSWORD_HASH = await hashPassword(PASSWORD, 1024);

const ensureTestDatabase = async () => {
  const url = new URL(base);
  const database = url.pathname.slice(1);
  // Test files start together, so only a name made for tests is ever touched, and only created once.
  if (!database.endsWith('_test')) throw new Error('TEST_DATABASE_URL must name a database ending in _test.');
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.href });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock(724003)');
    if (!(await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database])).rowCount) await client.query(`CREATE DATABASE ${pg.escapeIdentifier(database)} TEMPLATE template0`);
  } finally { await client.end(); }
};

export const startShop = async (options: { razorpay?: boolean } = {}) => {
  const name = `katta_test_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  await ensureTestDatabase();
  // Not waiting for the disk is fine for throwaway data; locking and rules behave the same.
  const db = createDb(base, `-c search_path=${name} -c synchronous_commit=off`);
  await db.query(`CREATE SCHEMA ${name}`);
  await migrate(db);
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'katta-test-'));

  const mails: Mail[] = [];
  const alerts: string[][] = [];
  const gateway = { orders: new Map<string, GatewayOrder>(), payments: new Map<string, GatewayPayment>(), failNext: false, alertFails: false };
  const sign = (payload: string, secret: string) => createHmac('sha256', secret).update(payload).digest('hex');
  const context: Context = {
    config: loadConfig({ NODE_ENV: 'test', DATABASE_URL: base, PUBLIC_URL: ORIGIN, DATA_DIR: dataDir, WEB_DIR: path.join(dataDir, 'web') }),
    db,
    catalog: createCatalogCache(),
    razorpay: options.razorpay === false ? null : {
      keyId: 'rzp_test_fake',
      async createOrder({ amount, receipt }) {
        if (gateway.failNext) { gateway.failNext = false; throw new Error('gateway down'); }
        const order = { id: `order_${randomUUID().slice(0, 8)}`, amount, receipt, status: 'created' };
        gateway.orders.set(order.id, order);
        return order;
      },
      getOrder: async (id) => gateway.orders.get(id) ?? Promise.reject(new Error('no such order')),
      getPayment: async (id) => gateway.payments.get(id) ?? Promise.reject(new Error('no such payment')),
      isPaymentSigned: (order, payment, signature) => signature === sign(`${order}|${payment}`, 'secret'),
      isWebhookSigned: (body, signature) => signature === sign(body.toString(), 'webhook'),
    },
    ownerAlert: async (params) => { if (gateway.alertFails) throw new Error('whatsapp down'); alerts.push(params); },
    mail: async (mail) => { mails.push(mail); },
    google: null,
  };
  const app = await buildApp(context);

  const addUser = async (role: 'customer' | 'admin' = 'customer', email = `${randomUUID().slice(0, 8)}@example.com`) =>
    (await db.query('INSERT INTO users (email, password_hash, name, role, email_verified_at) VALUES ($1, $2, $3, $4, now()) RETURNING id', [email, PASSWORD_HASH, `Test ${role}`, role])).rows[0]!.id as string;

  let visitor = 0;
  /** A browser: keeps its cookie and has its own address, so limits don't mix between tests. */
  const browser = () => {
    const ip = `10.0.${Math.floor(++visitor / 250)}.${visitor % 250 + 1}`;
    let cookie = '';
    const send = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', address: string, body?: unknown, headers: Record<string, string> = {}) => {
      const response = await app.inject({ method, url: address, remoteAddress: ip, headers: { ...(method === 'GET' ? {} : { origin: ORIGIN }), ...(cookie ? { cookie } : {}), ...headers }, ...(body === undefined ? {} : { payload: body as object }) });
      const set = response.cookies.find((item) => item.name === 'katta_session');
      if (set) cookie = set.value ? `katta_session=${set.value}` : '';
      let data: any = response.body;
      try { data = response.json(); } catch { /* not JSON */ }
      return { status: response.statusCode, data, headers: response.headers, raw: response.rawPayload };
    };
    return { send, get: (address: string, headers?: Record<string, string>) => send('GET', address, undefined, headers), post: (address: string, body?: unknown, headers?: Record<string, string>) => send('POST', address, body, headers), cookie: () => cookie, setCookie: (value: string) => { cookie = value; } };
  };
  const signedIn = async (role: 'customer' | 'admin' = 'customer') => {
    const email = `${randomUUID().slice(0, 8)}@example.com`;
    const id = await addUser(role, email);
    const client = browser();
    const { status } = await client.post('/api/auth/login', { email, password: PASSWORD });
    if (status !== 200) throw new Error(`sign-in failed: ${status}`);
    return { ...client, id, email };
  };

  const brandId = (await db.query(`INSERT INTO brands (name, slug) VALUES ('Ebco', 'ebco') RETURNING id`)).rows[0]!.id as string;
  const categoryId = (await db.query(`INSERT INTO categories (name, slug) VALUES ('Hinges', 'hinges') RETURNING id`)).rows[0]!.id as string;
  const addProduct = async (values: { name?: string; price?: number; stock?: number; is_active?: boolean; variants?: unknown[] } = {}) =>
    (await db.query('INSERT INTO products (name, price, stock, is_active, variants, brand_id, category_id, images) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
      [values.name ?? `Hinge ${randomUUID().slice(0, 6)}`, values.price ?? 100, values.stock ?? 10, values.is_active ?? true, JSON.stringify(values.variants ?? []), brandId, categoryId, ['/images/a.jpg']])).rows[0]!.id as string;
  const stockOf = async (id: string) => (await db.query('SELECT stock FROM products WHERE id = $1', [id])).rows[0]!.stock as number;

  /** A valid checkout request with the total the customer would see. */
  const checkoutBody = async (client: ReturnType<typeof browser>, items: { product_id: string; quantity: number; price: number }[], extra: object = {}) => {
    const lines = items.map(({ product_id, quantity }) => ({ product_id, quantity }));
    const { data } = await client.post('/api/cart/discount', { items: lines });
    const subtotal = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
    return { items: lines, expected_total_paise: subtotal - Math.round(subtotal * Math.round(data.percent * 100) / 10_000), address: 'Test Person, Shop 12, MI Road, Jaipur 302001', phone: '9900000000', ...extra };
  };
  const stop = async () => { await app.close(); await db.query(`DROP SCHEMA ${name} CASCADE`); await db.close(); await rm(dataDir, { recursive: true, force: true }); };
  return { app, db, context, mails, alerts, gateway, sign, browser, signedIn, addUser, addProduct, stockOf, checkoutBody, brandId, categoryId, dataDir, stop };
};
export type Shop = Awaited<ReturnType<typeof startShop>>;
/** Work that carries on after the answer (emails, owner alerts) gets a moment to finish. */
export const settle = async (check: () => boolean) => { for (let tries = 0; tries < 100 && !check(); tries += 1) await new Promise((resolve) => setTimeout(resolve, 20)); };
