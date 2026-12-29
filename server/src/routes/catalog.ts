import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { expandSearchQuery } from '../../../src/lib/search.ts';
import { PRODUCT_FROM, SUMMARY_COLUMNS } from '../catalog.ts';
import { read, requireUser, type Context } from '../context.ts';
import { one } from '../db.ts';
import { notFound } from '../errors.ts';
import type { ShopWindow } from '../shopWindow.ts';

const Id = z.object({ id: z.uuid('That product link is not valid.') });
const Review = z.object({ rating: z.int().min(1).max(5), comment: z.string().trim().min(1, 'Please write something.').max(2000) });
const REVIEW_COLUMNS = 'id, product_id, rating, comment, created_at';

export const catalogRoutes = (app: FastifyInstance, { db, catalog, shop }: Context & { shop: ShopWindow }): void => {
  app.get('/catalog', (request, reply) => catalog.send('catalog', shop.loaders.catalog, request, reply));
  app.get('/catalog/list', (request, reply) => catalog.send('catalog-list', shop.list, request, reply));
  app.get('/categories', (request, reply) => catalog.send('categories', shop.loaders.categories, request, reply));
  app.get('/categories/cards', (request, reply) => catalog.send('category-cards', shop.loaders['category-cards'], request, reply));
  app.get('/brands/cards', (request, reply) => catalog.send('brand-cards', shop.loaders['brand-cards'], request, reply));
  app.get('/products/recent', (request, reply) => catalog.send('recent', shop.loaders.recent, request, reply));
  // The start of a shop page: same address query as the page itself.
  app.get('/shop', async (request) => shop.shopStart(new URL(request.url.slice(0, 2000), 'http://site').searchParams));

  app.get('/products', async (request) => {
    const { ids } = read(z.object({ ids: z.string().max(8000) }), request.query);
    const list = ids.split(',').filter((id) => z.uuid().safeParse(id).success).slice(0, 200);
    return list.length ? (await db.query(`SELECT ${SUMMARY_COLUMNS} ${PRODUCT_FROM} WHERE p.is_active AND p.id = ANY($1::uuid[])`, [list])).rows : [];
  });

  app.get('/search', async (request) => {
    const { q, limit } = read(z.object({ q: z.string().max(100), limit: z.coerce.number().int().min(1).max(20).default(6) }), request.query);
    // Every word must match, either as typed or as one of its translations ("kabja" -> hinge).
    const words = expandSearchQuery(q).slice(0, 8);
    if (!words.length) return [];
    const patterns = words.map((alternatives) => alternatives.map((word) => `%${word.replace(/[\\%_]/g, '\\$&')}%`));
    return (await db.query(
      `SELECT ${SUMMARY_COLUMNS} ${PRODUCT_FROM}
       WHERE p.is_active AND ${patterns.map((_, index) => `p.name ILIKE ANY($${index + 2}::text[])`).join(' AND ')}
       ORDER BY p.name LIMIT $1`,
      [limit, ...patterns],
    )).rows;
  });

  app.get('/products/:id', async (request) => {
    const { id } = read(Id, request.params);
    const product = await one(db, `SELECT p.*, ${SUMMARY_COLUMNS} ${PRODUCT_FROM} WHERE p.id = $1 AND p.is_active`, [id]);
    if (!product) throw notFound('This product');
    return product;
  });

  app.get('/products/:id/related', async (request) => {
    const { id } = read(Id, request.params);
    return (await db.query(
      `SELECT ${SUMMARY_COLUMNS} ${PRODUCT_FROM}
       WHERE p.is_active AND p.id <> $1 AND p.category_id = (SELECT category_id FROM products WHERE id = $1)
       ORDER BY p.created_at DESC, p.id LIMIT 5`, [id])).rows;
  });

  app.get('/products/:id/reviews', async (request) => {
    const { id } = read(Id, request.params);
    return (await db.query(`SELECT ${REVIEW_COLUMNS} FROM reviews WHERE product_id = $1 ORDER BY created_at DESC LIMIT 200`, [id])).rows;
  });

  app.post('/products/:id/reviews', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (request, reply) => {
    const user = requireUser(request);
    const { id } = read(Id, request.params);
    const { rating, comment } = read(Review, request.body);
    const review = await one(db,
      `INSERT INTO reviews (product_id, user_id, rating, comment)
       SELECT id, $2, $3, $4 FROM products WHERE id = $1 AND is_active RETURNING ${REVIEW_COLUMNS}`,
      [id, user.id, rating, comment]);
    if (!review) throw notFound('This product');
    return reply.code(201).send(review);
  });
};
