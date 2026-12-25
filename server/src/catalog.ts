import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Queryable } from './db.ts';

/** Product columns for lists, with the category and brand the website expects inside each row. */
export const SUMMARY_COLUMNS = `
  p.id, p.name, p.price, p.image_url, p.images, p.category_id, p.created_at, p.stock, p.variants,
  CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'parent_id', c.parent_id) END AS categories,
  jsonb_build_object('name', b.name, 'slug', b.slug) AS brands`;
export const PRODUCT_FROM = 'FROM products p JOIN brands b ON b.id = p.brand_id LEFT JOIN categories c ON c.id = p.category_id';

const compress = promisify(gzip);
interface Entry { body: Buffer; zipped: Buffer; etag: string }

export interface CatalogCache {
  /** Sends the stored answer, loading it first when needed. */
  send(name: string, load: () => Promise<unknown>, request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply>;
  /** Call after any change to products, categories or brands. */
  clear(): void;
}

/**
 * Shop-window answers are the same for every visitor and the full product list
 * is large, so each is prepared once, compressed, and reused until something
 * changes. Browsers that already have the current copy get a tiny "unchanged".
 */
export const createCatalogCache = (maxAgeMs = 60_000): CatalogCache => {
  let entries = new Map<string, { until: number; entry: Promise<Entry> }>();
  const prepare = async (load: () => Promise<unknown>): Promise<Entry> => {
    const body = Buffer.from(JSON.stringify(await load()));
    return { body, zipped: await compress(body), etag: `"${createHash('sha1').update(body).digest('base64url')}"` };
  };
  return {
    async send(name, load, request, reply) {
      let stored = entries.get(name);
      if (!stored || stored.until < Date.now()) {
        const entry = prepare(load);
        const current = entries;
        stored = { until: Date.now() + maxAgeMs, entry };
        current.set(name, stored);
        entry.catch(() => { if (current.get(name)?.entry === entry) current.delete(name); });
      }
      const { body, zipped, etag } = await stored.entry;
      reply.header('etag', etag).header('cache-control', 'no-cache').header('vary', 'accept-encoding');
      if (request.headers['if-none-match'] === etag) return reply.code(304).send();
      reply.type('application/json; charset=utf-8');
      return /\bgzip\b/.test(String(request.headers['accept-encoding'] ?? '')) ? reply.header('content-encoding', 'gzip').send(zipped) : reply.send(body);
    },
    // A new map, so an answer still loading from before the change is not kept.
    clear() { entries = new Map(); },
  };
};

export const loadCatalog = async (db: Queryable) =>
  (await db.query(`SELECT ${SUMMARY_COLUMNS} ${PRODUCT_FROM} WHERE p.is_active ORDER BY p.id`)).rows;
