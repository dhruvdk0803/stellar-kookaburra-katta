import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ORIGIN, PASSWORD, settle, startShop, type Shop } from './helpers.ts';

let shop: Shop;
before(async () => { shop = await startShop(); });
after(() => shop.stop());

const tokenIn = (text: string) => /token=([\w-]+)/.exec(text)![1]!;
const mailTo = async (email: string, count = 1) => { await settle(() => shop.mails.filter((mail) => mail.to === email).length >= count); return shop.mails.filter((mail) => mail.to === email).at(-1)!; };

test('register, confirm, sign out, sign in', async () => {
  const visitor = shop.browser();
  const registered = await visitor.post('/api/auth/register', { name: 'Asha', email: ' Asha@Example.com ', password: 'laminate-2026' });
  assert.deepEqual([registered.status, registered.data], [200, { needsConfirmation: true }]);
  const early = await visitor.post('/api/auth/login', { email: 'asha@example.com', password: 'laminate-2026' });
  assert.equal(early.status, 403);
  const token = tokenIn((await mailTo('asha@example.com')).text);
  assert.equal((await visitor.post('/api/auth/confirm-email', { token })).status, 200);
  assert.equal((await visitor.get('/api/auth/me')).data.user.name, 'Asha');
  assert.equal((await shop.browser().post('/api/auth/confirm-email', { token })).status, 400);

  const old = visitor.cookie();
  await visitor.post('/api/auth/logout');
  assert.equal((await visitor.get('/api/auth/me')).data.user, null);
  visitor.setCookie(old);
  assert.equal((await visitor.get('/api/auth/me')).data.user, null, 'the old cookie must be dead on the server too');
  assert.equal((await visitor.post('/api/auth/login', { email: 'ASHA@example.com', password: 'laminate-2026' })).status, 200);
});

test('nobody can find out who has an account', async () => {
  await shop.addUser('customer', 'known@example.com');
  const visitor = shop.browser();
  const [known, unknown] = [await visitor.post('/api/auth/login', { email: 'known@example.com', password: 'wrong-pass' }), await visitor.post('/api/auth/login', { email: 'nobody@example.com', password: 'wrong-pass' })];
  assert.deepEqual([known.status, known.data], [unknown.status, unknown.data]);
  assert.deepEqual((await visitor.post('/api/auth/forgot-password', { email: 'known@example.com' })).data, (await visitor.post('/api/auth/forgot-password', { email: 'nobody@example.com' })).data);
  const again = await visitor.post('/api/auth/register', { name: 'X', email: 'known@example.com', password: 'another-pass-1' });
  assert.deepEqual(again.data, { needsConfirmation: true });
  assert.equal((await visitor.post('/api/auth/login', { email: 'known@example.com', password: PASSWORD })).status, 200, 'the real password still works');
});

test('a password reset signs every other device out and works once', async () => {
  const phone = await shop.signedIn(), laptop = shop.browser(), visitor = shop.browser();
  await laptop.post('/api/auth/login', { email: phone.email, password: PASSWORD });
  await visitor.post('/api/auth/forgot-password', { email: phone.email });
  const first = tokenIn((await mailTo(phone.email)).text);
  await visitor.post('/api/auth/forgot-password', { email: phone.email });
  const token = tokenIn((await mailTo(phone.email, 2)).text);
  assert.equal((await visitor.post('/api/auth/reset-password', { token: first, password: 'brand-new-pass' })).status, 400, 'only the newest link works');
  assert.equal((await visitor.post('/api/auth/reset-password', { token, password: 'short' })).status, 400);
  assert.equal((await visitor.post('/api/auth/reset-password', { token, password: 'brand-new-pass' })).status, 200);
  assert.equal((await visitor.post('/api/auth/reset-password', { token, password: 'brand-new-pass' })).status, 400);
  assert.deepEqual([(await phone.get('/api/auth/me')).data.user, (await laptop.get('/api/auth/me')).data.user], [null, null]);
  assert.equal((await phone.post('/api/auth/login', { email: phone.email, password: PASSWORD })).status, 401);
});

test('an expired link does nothing', async () => {
  const user = await shop.signedIn();
  await user.post('/api/auth/forgot-password', { email: user.email });
  const token = tokenIn((await mailTo(user.email)).text);
  await shop.db.query(`UPDATE email_tokens SET expires_at = now() - interval '1 minute' WHERE user_id = $1`, [user.id]);
  assert.equal((await user.post('/api/auth/reset-password', { token, password: 'brand-new-pass' })).status, 400);
});

test('guessing is slowed down, even from many addresses', async () => {
  await shop.addUser('customer', 'target@example.com');
  for (let tries = 0; tries < 10; tries += 1) assert.equal((await shop.browser().post('/api/auth/login', { email: 'target@example.com', password: `guess-${tries}` })).status, 401);
  assert.equal((await shop.browser().post('/api/auth/login', { email: 'target@example.com', password: PASSWORD })).status, 429);
});

test('other websites cannot act for a signed-in customer', async () => {
  const user = await shop.signedIn();
  const change = (headers: Record<string, string>) => user.send('PATCH', '/api/auth/me', { name: 'Changed', phone: '9900000000' }, headers);
  assert.equal((await change({ origin: 'https://evil.example' })).status, 403);
  assert.equal((await change({ 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await change({ origin: ORIGIN })).data.user.name, 'Changed');
});

test('customers cannot make themselves an admin', async () => {
  const user = await shop.signedIn();
  const { data } = await user.send('PATCH', '/api/auth/me', { name: 'Me', phone: '', role: 'admin' });
  assert.equal(data.user.role, 'customer');
});

test('Google joins the right account and disarms a password someone else set', async () => {
  let nonce = '';
  const profile = { sub: 'g-1', email: 'gita@example.com', emailVerified: true, name: 'Gita' };
  shop.context.google = { authorizeUrl: (input) => { nonce = input.nonce; return `https://google.test/?state=${input.state}`; }, exchange: async (input) => { assert.equal(input.nonce, nonce); return profile; } };
  const { buildApp } = await import('../src/app.ts');
  const app = await buildApp(shop.context);
  const signIn = async (tamper = false) => {
    const start = await app.inject({ url: '/api/auth/google?next=/checkout' });
    const cookie = start.cookies.find((item) => item.name === 'katta_google')!;
    const state = new URL(start.headers.location!).searchParams.get('state');
    return app.inject({ url: `/api/auth/google/callback?code=c&state=${tamper ? 'x' : state}`, cookies: { katta_google: cookie.value } });
  };
  // An attacker registered Gita's address first, but could never confirm it.
  await shop.browser().post('/api/auth/register', { name: 'Attacker', email: 'gita@example.com', password: 'attacker-pass' });
  assert.match((await signIn(true)).headers.location!, /error=google/);
  assert.equal((await signIn()).headers.location, `${ORIGIN}/checkout`);
  await signIn();
  const { rows } = await shop.db.query(`SELECT password_hash, email_verified_at FROM users WHERE email = 'gita@example.com'`);
  assert.deepEqual([rows.length, rows[0]!.password_hash, rows[0]!.email_verified_at !== null], [1, null, true]);
  await app.close();
});

test('Google sign-in in the Android app: only the app that asked gets in, once', async () => {
  let nonce = '';
  const profile = { sub: 'g-app', email: 'app@example.com', emailVerified: true, name: 'App' };
  const google = { authorizeUrl: (input: { state: string; nonce: string }) => { nonce = input.nonce; return `https://google.test/?state=${input.state}`; }, exchange: async (input: { nonce: string }) => { assert.equal(input.nonce, nonce); return profile; } };
  const { buildApp } = await import('../src/app.ts');
  const app = await buildApp({ ...shop.context, google });
  const verifier = 'v'.repeat(43);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const inBrowser = async (tamper = false) => {
    const start = await app.inject({ url: `/api/auth/google?next=/checkout&app=${challenge}` });
    const cookie = start.cookies.find((item) => item.name === 'katta_google')!;
    const state = tamper ? 'x' : new URL(start.headers.location as string).searchParams.get('state');
    return app.inject({ url: `/api/auth/google/callback?code=c&state=${state}`, cookies: { katta_google: cookie.value } });
  };
  const codeIn = (html: string) => /com\.kattainterior\.app:\/\/signin\?code=([\w-]+)/.exec(html)![1]!;
  const swap = (code: string, proof = verifier) => app.inject({ method: 'POST', url: '/api/auth/google/app', payload: { code, verifier: proof } });

  const page = await inBrowser();
  assert.equal(page.cookies.some((item) => item.name === 'katta_session' && item.value), false, 'the browser stays signed out');
  const code = codeIn(page.body);
  const inApp = await swap(code);
  assert.deepEqual([inApp.statusCode, inApp.json()], [200, { next: '/checkout' }]);
  const session = inApp.cookies.find((item) => item.name === 'katta_session')!.value;
  const me = await app.inject({ url: '/api/auth/me', cookies: { katta_session: session } });
  assert.equal(me.json().user.email, 'app@example.com');
  assert.equal((await swap(code)).statusCode, 400, 'a code works once');

  const stolen = codeIn((await inBrowser()).body);
  assert.equal((await swap(stolen, 'w'.repeat(43))).statusCode, 400, 'a code is useless without the secret');
  assert.equal((await swap(stolen)).statusCode, 400, 'and a wrong try uses it up');
  assert.match((await inBrowser(true)).body, /signin\?error=google/);
  assert.equal((await app.inject({ url: '/api/auth/google?app=short' })).statusCode, 400);
  await app.close();
});

test('customers can delete their account; orders stay without their details', async () => {
  const { rows: [plain] } = await shop.db.query(`INSERT INTO users (email, name, phone) VALUES ('plain@example.com', 'Plain', '99') RETURNING id`);
  const { rows: [buyer] } = await shop.db.query(`INSERT INTO users (email, name, phone) VALUES ('buyer@example.com', 'Buyer', '98') RETURNING id`);
  const { rows: [boss] } = await shop.db.query(`INSERT INTO users (email, role) VALUES ('boss@example.com', 'admin') RETURNING id`);
  await shop.db.query(`INSERT INTO google_accounts (google_sub, user_id) VALUES ('g-buyer', $1)`, [buyer!.id]);
  await shop.db.query(`INSERT INTO orders (user_id, status, total_amount, address, delivery_latitude, delivery_longitude) VALUES ($1, 'delivered', 10, 'MI Road', 26.9, 75.8), ($1, 'shipped', 10, 'MI Road', 26.9, 75.8)`, [buyer!.id]);
  const remove = async (id: string) => {
    const token = `token-${id}`;
    await shop.db.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')`, [createHash('sha256').update(token).digest('hex'), id]);
    const cookies = { katta_session: token };
    const answer = await shop.app.inject({ method: 'DELETE', url: '/api/auth/me', cookies });
    return { status: answer.statusCode, user: (await shop.app.inject({ url: '/api/auth/me', cookies })).json().user };
  };
  assert.equal((await shop.app.inject({ method: 'DELETE', url: '/api/auth/me' })).statusCode, 401);
  assert.deepEqual(await remove(plain!.id), { status: 200, user: null });
  assert.equal((await shop.db.query('SELECT 1 FROM users WHERE id = $1', [plain!.id])).rowCount, 0);

  assert.deepEqual(await remove(buyer!.id), { status: 200, user: null });
  const left = (await shop.db.query('SELECT email, name, phone FROM users WHERE id = $1', [buyer!.id])).rows[0];
  assert.deepEqual(left, { email: `deleted-${buyer!.id}@deleted.invalid`, name: 'Deleted account', phone: null });
  assert.equal((await shop.db.query('SELECT 1 FROM google_accounts WHERE user_id = $1', [buyer!.id])).rowCount, 0);
  const orders = (await shop.db.query('SELECT status, delivery_latitude FROM orders WHERE user_id = $1 ORDER BY status', [buyer!.id])).rows;
  assert.deepEqual(orders, [{ status: 'delivered', delivery_latitude: null }, { status: 'shipped', delivery_latitude: 26.9 }]);

  const kept = await remove(boss!.id);
  assert.deepEqual([kept.status, kept.user.email], [403, 'boss@example.com']);
});

test('passwords copied from Supabase keep working', async () => {
  // Supabase writes the $2a$ kind of bcrypt hash.
  const { default: bcrypt } = await import('bcryptjs');
  const hash = bcrypt.hashSync('old-supabase-pass', 10).replace('$2b$', '$2a$');
  await shop.db.query(`INSERT INTO users (email, password_hash, email_verified_at) VALUES ('moved@example.com', $1, now())`, [hash]);
  assert.equal((await shop.browser().post('/api/auth/login', { email: 'moved@example.com', password: 'old-supabase-pass' })).status, 200);
  const stored = (await shop.db.query(`SELECT password_hash FROM users WHERE email = 'moved@example.com'`)).rows[0]!.password_hash;
  assert.match(stored, /^scrypt\$/, 'upgraded on the first sign-in');
  assert.equal((await shop.browser().post('/api/auth/login', { email: 'moved@example.com', password: 'old-supabase-pass' })).status, 200);
});

test('before the shop has a mailbox, customers can still open an account and order', async () => {
  const { buildApp } = await import('../src/app.ts');
  const app = await buildApp({ ...shop.context, mail: null, razorpay: null });
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url: `/api/auth/${url}`, payload });
  const details = { name: 'Early', email: 'early@example.com', password: 'early-bird-1' };
  const made = await post('register', details);
  const cookie = made.cookies.find((item) => item.name === 'katta_session')!;
  const me = (await app.inject({ url: '/api/auth/me', cookies: { katta_session: cookie.value } })).json();
  assert.deepEqual([made.json(), me.user.name, me.onlinePayment], [{ needsConfirmation: false }, 'Early', false]);
  assert.equal((await post('register', { ...details, password: 'thief-pass-1' })).statusCode, 409);
  assert.equal((await post('login', details)).statusCode, 200);
  assert.equal((await post('forgot-password', details)).statusCode, 503);
  // Once a mailbox exists, that account keeps working and nobody can take it over by registering again.
  const visitor = shop.browser();
  await visitor.post('/api/auth/register', { ...details, password: 'thief-pass-1' });
  assert.equal((await visitor.post('/api/auth/login', { ...details, password: 'thief-pass-1' })).status, 401);
  assert.equal((await visitor.post('/api/auth/login', details)).status, 200);
  await app.close();
});
