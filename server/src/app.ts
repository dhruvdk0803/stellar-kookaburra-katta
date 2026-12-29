import { mkdirSync } from 'node:fs';
import path from 'node:path';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import serveFiles from '@fastify/static';
import fastify from 'fastify';
import { findSessionUser, SESSION_COOKIE } from './auth.ts';
import type { Context } from './context.ts';
import { fromDatabase, HttpError } from './errors.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { catalogRoutes } from './routes/catalog.ts';
import { createPages } from './pages.ts';
import { orderRoutes, webhookRoutes } from './routes/orders.ts';
import { createShopWindow } from './shopWindow.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const buildApp = async (context: Context) => {
  const { config, db } = context;
  const app = fastify({
    trustProxy: config.TRUST_PROXY,
    bodyLimit: 1024 * 1024,
    logger: {
      level: config.NODE_ENV === 'test' ? 'silent' : config.NODE_ENV === 'production' ? 'info' : 'warn',
      // Query strings can hold one-time codes, so they stay out of the log.
      serializers: { req: (request) => ({ method: request.method, url: String(request.url).split('?')[0], ip: request.ip }) },
    },
  });

  app.setErrorHandler((error: unknown, request, reply) => {
    const known = fromDatabase(error);
    if (known instanceof HttpError) {
      if (known.status >= 500) request.log.error({ err: error }, known.message);
      return reply.code(known.status).send({ error: known.message, ...known.extra });
    }
    const status = (known as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) return reply.code(429).send({ error: 'Too many tries. Please wait a few minutes and try again.' });
    if (status >= 400 && status < 500) return reply.code(status).send({ error: 'The request was not understood. Please reload the page and try again.' });
    request.log.error({ err: error }, 'Unexpected error');
    return reply.code(500).send({ error: 'Something went wrong on our side. Please try again.' });
  });

  await app.register(cookie);
  // Counts requests to the API only. Photos and page files are cheap to send, and
  // many mobile customers share one address, so a limit there would hide photos.
  await app.register(rateLimit, { global: true, max: 1200, timeWindow: '1 minute', allowList: (request) => !request.url.startsWith('/api/') });

  app.addHook('onSend', async (_request, reply) => {
    reply.header('x-content-type-options', 'nosniff').header('x-frame-options', 'DENY').header('referrer-policy', 'strict-origin-when-cross-origin');
    if (config.PUBLIC_URL.startsWith('https:')) reply.header('strict-transport-security', 'max-age=31536000');
  });

  const ownOrigins = new Set([new URL(config.PUBLIC_URL).origin]);
  if (config.NODE_ENV !== 'production') ownOrigins.add(`http://localhost:${config.PORT}`).add(`http://127.0.0.1:${config.PORT}`);

  const shop = createShopWindow(db, context.catalog);
  const pages = await createPages({ webDir: config.WEB_DIR, db, cache: context.catalog, shop, log: app.log });

  await app.register(async (api) => {
    api.decorateRequest('user', null);
    api.addHook('onRequest', async (request, reply) => {
      // Another website open in the same browser must not be able to act as the customer.
      if (!SAFE_METHODS.has(request.method)) {
        const { origin } = request.headers;
        if ((origin && !ownOrigins.has(origin)) || request.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'This request came from another website.');
      }
      reply.header('cache-control', 'no-store');
      const token = request.cookies[SESSION_COOKIE];
      if (token) request.user = await findSessionUser(db, token);
    });
    api.get('/health', async () => { await db.query('SELECT 1'); return { ok: true }; });
    // Open tabs ask this now and then, and move to a newer website when there is one.
    api.get('/version', async () => ({ version: pages?.version ?? '', commit: config.KATTA_COMMIT }));
    api.register(async (scope) => catalogRoutes(scope, { ...context, shop }));
    api.register(async (scope) => orderRoutes(scope, context));
    api.register(async (scope) => authRoutes(scope, context), { prefix: '/auth' });
    api.register(async (scope) => adminRoutes(scope, context), { prefix: '/admin' });
    api.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: 'There is nothing at this address.' }));
  }, { prefix: '/api' });
  // Outside the group above: Razorpay's own server calls it, with a signature instead of a cookie.
  await app.register(async (scope) => webhookRoutes(scope, context), { prefix: '/api' });

  const media = path.join(config.DATA_DIR, 'media');
  mkdirSync(media, { recursive: true });
  await app.register(serveFiles, { root: media, prefix: '/media/', maxAge: '365d', immutable: true, index: false, dotfiles: 'deny' });

  if (pages) {
    app.get('/', (request, reply) => pages.send(request, reply));
    await app.register(serveFiles, {
      root: config.WEB_DIR, prefix: '/', decorateReply: false, wildcard: true, dotfiles: 'deny', cacheControl: false,
      // Pages are sent below. Files the build has already compressed go out as they are.
      index: false, preCompressed: true,
      setHeaders: (reply, file) => {
        const relative = path.relative(config.WEB_DIR, file).replaceAll('\\', '/');
        // Built files carry a fingerprint in their name, so they never change.
        reply.header('cache-control', relative.startsWith('assets/') ? 'public, max-age=31536000, immutable' : relative === 'index.html' ? 'no-cache' : 'public, max-age=86400, stale-while-revalidate=604800');
      },
    });
  }
  app.setNotFoundHandler((request, reply) => {
    const { pathname } = new URL(request.url, 'http://site');
    // Pages are drawn by the website itself; a missing file is really missing.
    if (request.method !== 'GET' || /^\/(api|media|assets|images)\//.test(pathname) || /\.\w{2,5}$/.test(pathname) || !pages) {
      return reply.code(404).send({ error: 'There is nothing at this address.' });
    }
    if (/^\/projects(\/|$)/.test(pathname)) return reply.redirect('/ideas', 301);
    return pages.send(request, reply);
  });
  return app;
};
