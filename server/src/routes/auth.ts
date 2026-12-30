import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { createEmailToken, endSession, hashToken, newToken, SESSION_COOKIE, startSession, useEmailToken } from '../auth.ts';
import { read, requireUser, type Routes } from '../context.ts';
import { one } from '../db.ts';
import { HttpError } from '../errors.ts';
import { checkPassword, hashPassword } from '../passwords.ts';
import type { Mail } from '../services.ts';

const Email = z.string().trim().toLowerCase().max(200).pipe(z.email('Enter a valid email address.'));
const NewPassword = z.string().min(8, 'Use at least 8 characters.').max(200, 'That password is too long.');
const Name = z.string().trim().max(60);
const Token = z.string().min(20).max(100);

const WRONG_LOGIN = 'That email and password don’t match. Check them, or reset your password.';
const NEXT_PATHS = ['/account', '/admin', '/checkout', '/cart', '/wishlist'];
const GOOGLE_COOKIE = 'katta_google';
/** Address that opens the Android app (mobile/android/app/src/main/AndroidManifest.xml). */
const APP_LINK = 'com.kattainterior.app://signin';
const HANDOVER_MS = 2 * 60_000;
const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url');

/** Browsers may refuse to open an app by themselves, so there is a button too. */
const backToAppPage = (query: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Katta Interiors</title>
<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:system-ui,sans-serif;color:#141412;text-align:center}a{background:#141412;color:#fff;text-decoration:none;padding:.875rem 2rem;border-radius:.5rem;font-weight:600}</style></head>
<body><h1>Almost done</h1><p>Go back to the app to continue.</p><a id="app" href="${APP_LINK}?${query}">Open the Katta app</a>
<script>location.href = document.getElementById('app').href;</script></body></html>`;

// Wrong passwords per email address, on top of the per-visitor limit, so many
// computers together can't keep guessing at one account.
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60_000;

export const authRoutes: Routes = (app, { db, config, mail, google, razorpay }) => {
  const failures = new Map<string, { count: number; until: number }>();
  // Google refuses to work inside the Android app, so there the sign-in happens in the phone's browser.
  // The app then swaps a one-time code for its own session, and proves with a secret that it was
  // the one who asked: a code seen or sent by anyone else is worthless.
  const handovers = new Map<string, { userId: string; challenge: string; next: string; until: number }>();
  const strict = { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } };
  const emails = { config: { rateLimit: { max: 6, timeWindow: '10 minutes' } } };
  const link = (route: string, token: string) => new URL(`${route}?token=${token}`, config.PUBLIC_URL).href;
  // The answer never waits for the mail server and never depends on it, which
  // would otherwise reveal whether an address has an account.
  const post = (message: Mail) => void mail?.(message).catch((error) => app.log.error({ err: error }, 'Email was not sent'));

  app.get('/me', async (request) => ({ user: request.user, googleEnabled: Boolean(google), onlinePayment: Boolean(razorpay) }));

  app.post('/register', emails, async (request, reply) => {
    const input = read(z.object({ name: Name.min(1, 'Enter your name.'), email: Email, password: NewPassword }), request.body);
    const passwordHash = await hashPassword(input.password);
    if (!mail) {
      // No mailbox yet, so nobody can confirm an address. Customers may still open
      // an account and order; the address stays marked as unconfirmed.
      const user = await one(db, 'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id', [input.email, passwordHash, input.name]);
      if (!user) throw new HttpError(409, 'There’s already an account with this email. Sign in instead.');
      await startSession(db, config, reply, user.id);
      return { needsConfirmation: false };
    }
    const existing = await one(db, 'SELECT id, email_verified_at, last_login_at FROM users WHERE email = $1', [input.email]);
    if (existing?.email_verified_at || existing?.last_login_at) {
      post({ to: input.email, subject: 'You already have a Katta account', text: `Someone, hopefully you, tried to create an account with this email. You already have one.\n\nSign in: ${new URL('/login', config.PUBLIC_URL).href}\nForgot your password? ${new URL('/forgot-password', config.PUBLIC_URL).href}\n\nIf this wasn't you, you can ignore this email.` });
    } else {
      const token = await db.tx(async (client) => {
        // An address nobody has confirmed or used yet belongs to whoever confirms it, with the latest details.
        const user = await one(client,
          `INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3)
           ON CONFLICT (email) DO UPDATE SET password_hash = excluded.password_hash, name = excluded.name
             WHERE users.email_verified_at IS NULL AND users.last_login_at IS NULL
           RETURNING id`, [input.email, passwordHash, input.name]);
        return user && createEmailToken(client, user.id, 'confirm', 48);
      });
      if (token) post({ to: input.email, subject: 'Confirm your email for Katta Interiors', text: `Hello ${input.name},\n\nOpen this link to finish creating your account:\n${link('/confirm-email', token)}\n\nThe link works for 48 hours. If you didn't ask for this, you can ignore this email.` });
    }
    return { needsConfirmation: true };
  });

  app.post('/confirm-email', strict, async (request, reply) => {
    const { token } = read(z.object({ token: Token }), request.body);
    await db.tx(async (client) => {
      const userId = await useEmailToken(client, token, 'confirm');
      if (!userId) throw new HttpError(400, 'This link has expired or was already used. Sign in, or create the account again.');
      await client.query('UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1', [userId]);
      await startSession(client, config, reply, userId);
    });
    return { ok: true };
  });

  app.post('/login', strict, async (request, reply) => {
    const { email, password } = read(z.object({ email: Email, password: z.string().min(1).max(1000) }), request.body);
    const now = Date.now();
    if (failures.size > 5000) failures.forEach((entry, key) => { if (entry.until < now) failures.delete(key); });
    const failed = failures.get(email);
    if (failed && failed.until > now && failed.count >= MAX_FAILURES) throw new HttpError(429, 'Too many tries. Please wait 15 minutes, or reset your password.');

    const user = await one(db, 'SELECT id, password_hash, email_verified_at, last_login_at FROM users WHERE email = $1', [email]);
    const checked = await checkPassword(password, user?.password_hash);
    if (!checked.ok) {
      failures.set(email, { count: failed && failed.until > now ? failed.count + 1 : 1, until: now + FAILURE_WINDOW_MS });
      throw new HttpError(401, WRONG_LOGIN);
    }
    // Accounts opened before the shop had a mailbox keep working.
    if (mail && !user!.email_verified_at && !user!.last_login_at) throw new HttpError(403, 'Please open the confirmation link we emailed you first, then sign in.');
    failures.delete(email);
    if (checked.outdated) await db.query('UPDATE users SET password_hash = $2 WHERE id = $1 AND password_hash = $3', [user!.id, await hashPassword(password), user!.password_hash]);
    await startSession(db, config, reply, user!.id);
    return { ok: true };
  });

  app.post('/logout', async (request, reply) => {
    await endSession(db, config, reply, request.cookies[SESSION_COOKIE]);
    return { ok: true };
  });

  app.post('/forgot-password', emails, async (request) => {
    if (!mail) throw new HttpError(503, 'Password reset by email isn’t ready yet. Please message us on WhatsApp and we’ll help you sign in.');
    const { email } = read(z.object({ email: Email }), request.body);
    const user = await one(db, 'SELECT id FROM users WHERE email = $1', [email]);
    if (user) {
      const token = await db.tx((client) => createEmailToken(client, user.id, 'reset', 1));
      post({ to: email, subject: 'Reset your Katta password', text: `Open this link to choose a new password:\n${link('/reset-password', token)}\n\nThe link works for 1 hour. If you didn't ask for this, you can ignore this email.` });
    }
    return { ok: true };
  });

  app.post('/reset-password', strict, async (request, reply) => {
    const { token, password } = read(z.object({ token: Token, password: NewPassword }), request.body);
    const passwordHash = await hashPassword(password);
    await db.tx(async (client) => {
      const userId = await useEmailToken(client, token, 'reset');
      if (!userId) throw new HttpError(400, 'This reset link has expired or was already used. Please ask for a new one.');
      // Opening the emailed link also proves the address. Every other device is signed out.
      const user = await one(client, 'UPDATE users SET password_hash = $2, email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1 RETURNING email', [userId, passwordHash]);
      await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      failures.delete(user!.email);
      await startSession(client, config, reply, userId);
    });
    return { ok: true };
  });

  app.patch('/me', async (request) => {
    const user = requireUser(request);
    const input = read(z.object({ name: Name, phone: z.string().trim().max(16).regex(/^[\d+ ()-]*$/, 'Use digits only.') }), request.body);
    return { user: await one(db, 'UPDATE users SET name = $2, phone = $3 WHERE id = $1 RETURNING id, email, name, phone, role', [user.id, input.name, input.phone]) };
  });

  /** Orders are business records and stay, without the account's name, email and phone number. */
  app.delete('/me', strict, async (request, reply) => {
    const user = requireUser(request);
    if (user.role === 'admin') throw new HttpError(403, 'Staff accounts can’t be deleted here, so the shop is never locked out.');
    await db.tx(async (client) => {
      await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [user.id]);
      if (!(await one(client, 'SELECT 1 FROM orders WHERE user_id = $1 LIMIT 1', [user.id]))) {
        await client.query('DELETE FROM users WHERE id = $1', [user.id]);
        return;
      }
      for (const table of ['sessions', 'google_accounts', 'email_tokens']) await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [user.id]);
      await client.query('UPDATE reviews SET user_id = NULL WHERE user_id = $1', [user.id]);
      // The exact spot on the map is only needed until the goods have arrived.
      await client.query(`UPDATE orders SET delivery_latitude = NULL, delivery_longitude = NULL, delivery_location_label = NULL WHERE user_id = $1 AND status IN ('delivered', 'cancelled')`, [user.id]);
      await client.query(
        `UPDATE users SET email = 'deleted-' || id || '@deleted.invalid', name = 'Deleted account', phone = NULL,
           password_hash = NULL, email_verified_at = NULL, last_login_at = NULL WHERE id = $1`, [user.id]);
    });
    failures.delete(user.email);
    await endSession(db, config, reply, undefined);
    return { ok: true };
  });

  app.get('/google', strict, async (request, reply) => {
    if (!google) throw new HttpError(404, 'Google sign-in is not switched on.');
    const { next, app: challenge } = read(z.object({ next: z.string().optional(), app: z.string().regex(/^[\w-]{43}$/).optional() }), request.query);
    const state = newToken(), nonce = newToken(), verifier = newToken();
    const value = JSON.stringify({ state, nonce, verifier, next: next && NEXT_PATHS.includes(next) ? next : '/account', app: challenge });
    reply.setCookie(GOOGLE_COOKIE, value, { path: '/api/auth/google', httpOnly: true, sameSite: 'lax', secure: config.PUBLIC_URL.startsWith('https:'), maxAge: 600 });
    return reply.redirect(google.authorizeUrl({ state, nonce, challenge: sha256(verifier) }));
  });

  app.get('/google/callback', strict, async (request, reply) => {
    const { code, state } = request.query as { code?: string; state?: string };
    let saved: { state: string; nonce: string; verifier: string; next: string; app?: string } | null = null;
    try { saved = JSON.parse(request.cookies[GOOGLE_COOKIE] ?? 'null'); } catch { /* treated as missing */ }
    const toApp = (query: string) => reply.clearCookie(GOOGLE_COOKIE, { path: '/api/auth/google' }).type('text/html; charset=utf-8').send(backToAppPage(query));
    const back = (path: string) => saved?.app && path.startsWith('/login') ? toApp('error=google')
      : reply.clearCookie(GOOGLE_COOKIE, { path: '/api/auth/google' }).redirect(new URL(path, config.PUBLIC_URL).href);
    if (!google || !code || !saved || saved.state !== state) return back('/login?error=google');
    try {
      const profile = await google.exchange({ code, verifier: saved.verifier, nonce: saved.nonce });
      if (!profile.emailVerified || !profile.email) return back('/login?error=google');
      const appUser = await db.tx(async (client) => {
        let userId = (await one(client, 'SELECT user_id FROM google_accounts WHERE google_sub = $1', [profile.sub]))?.user_id as string | undefined;
        if (!userId) {
          // Same email: join the existing account. If its address was never confirmed, someone else may
          // have set that password, so it stops working now that Google has proved who owns the address.
          userId = (await one(client,
            `INSERT INTO users (email, name, email_verified_at) VALUES ($1, $2, now())
             ON CONFLICT (email) DO UPDATE SET
               password_hash = CASE WHEN users.email_verified_at IS NULL THEN NULL ELSE users.password_hash END,
               email_verified_at = coalesce(users.email_verified_at, now()),
               name = coalesce(nullif(users.name, ''), excluded.name)
             RETURNING id`, [profile.email, profile.name]))!.id as string;
          await client.query('INSERT INTO google_accounts (google_sub, user_id) VALUES ($1, $2)', [profile.sub, userId]);
        }
        // For the app, the browser itself stays signed out.
        if (saved.app) return userId;
        await startSession(client, config, reply, userId);
      });
      const next = NEXT_PATHS.includes(saved.next) ? saved.next : '/account';
      if (!appUser || !saved.app) return back(next);
      const now = Date.now(), handover = newToken();
      handovers.forEach((entry, key) => { if (entry.until < now) handovers.delete(key); });
      handovers.set(hashToken(handover), { userId: appUser, challenge: saved.app, next, until: now + HANDOVER_MS });
      return toApp(`code=${handover}`);
    } catch (error) {
      request.log.error({ err: error }, 'Google sign-in failed');
      return back('/login?error=google');
    }
  });

  app.post('/google/app', strict, async (request, reply) => {
    const { code, verifier } = read(z.object({ code: Token, verifier: Token }), request.body);
    const key = hashToken(code);
    const handover = handovers.get(key);
    // One try only, right or wrong.
    handovers.delete(key);
    if (!handover || handover.until < Date.now() || !timingSafeEqual(Buffer.from(sha256(verifier)), Buffer.from(handover.challenge))) {
      throw new HttpError(400, 'This sign-in has expired. Please try again.');
    }
    await startSession(db, config, reply, handover.userId);
    return { next: handover.next };
  });
};
