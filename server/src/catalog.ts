import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ProductSummary } from '../../src/lib/catalogList.ts';
import type { Queryable } from './db.ts';

/** Product columns for lists, with the category and brand the website expects inside each row. */
export const SUMMARY_COLUMNS = `
  p.id, p.name, p.price, p.image_url, p.images, p.category_id, p.created_at, p.stock, p.variants,
  CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'parent_id', c.parent_id) END AS categories,
  jsonb_build_object('name', b.name, 'slug', b.slug) AS brands`;
export const PRODUCT_FROM = 'FROM products p JOIN brands b ON b.id = p.brand_id LEFT JOIN categories c ON c.id = p.category_id';

const zip = promisify(gzip);
const brotli = promisify(brotliCompress);
export interface Packed { body: Buffer; gzip: Buffer; br: Buffer; etag: string }

/** `quality` 4 is quick enough for a page made on request; 10 is for answers kept for a while. */
export const pack = async (body: Buffer, quality: number): Promise<Packed> => {
  const [zipped, br] = await Promise.all([zip(body), brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } })]);
  return { body, gzip: zipped, br, etag: `"${createHash('sha1').update(body).digest('base64url')}"` };
};

/** Sends a prepared answer in the best form the browser understands, or "unchanged" when it has it already. */
export const sendPacked = ({ body, gzip: zipped, br, etag }: Packed, type: string, request: FastifyRequest, reply: FastifyReply): FastifyReply => {
  reply.header('etag', etag).header('cache-control', 'no-cache').header('vary', 'accept-encoding');
  if (request.headers['if-none-match'] === etag) return reply.code(304).send();
  reply.type(type);
  const accepts = String(request.headers['accept-encoding'] ?? '');
  if (/\bbr\b/.test(accepts)) return reply.header('content-encoding', 'br').send(br);
  return /\bgzip\b/.test(accepts) ? reply.header('content-encoding', 'gzip').send(zipped) : reply.send(body);
};

export interface CatalogCache {
  /** Sends the stored answer, loading it first when needed. */
  send(name: string, load: () => Promise<unknown>, request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply>;
  /** The same stored answer as a value, for the pages the server draws. Not to be changed by the caller. */
  get<T>(name: string, load: () => Promise<T>): Promise<T>;
  /** Changes after every `clear`, so anything made from these answers knows it is out of date. */
  generation(): number;
  /** Call after any change to products, categories or brands. */
  clear(): void;
}

/**
 * Shop-window answers are the same for every visitor and the full product list
 * is large, so each is prepared once, compressed, and reused until something
 * changes. Browsers that already have the current copy get a tiny "unchanged".
 */
export const createCatalogCache = (maxAgeMs = 60_000): CatalogCache => {
  let entries = new Map<string, { until: number; value: Promise<unknown> }>();
  let generation = 0;
  // Compressing well takes a moment, so an answer that turns out the same is not compressed again.
  const packed = new Map<string, { value: unknown; text: string; answer: Promise<Packed> }>();

  const get = <T>(name: string, load: () => Promise<T>): Promise<T> => {
    const stored = entries.get(name);
    if (stored && stored.until >= Date.now()) return stored.value as Promise<T>;
    const value = load();
    const current = entries;
    current.set(name, { until: Date.now() + maxAgeMs, value });
    value.catch(() => { if (current.get(name)?.value === value) current.delete(name); });
    return value;
  };
  return {
    get,
    async send(name, load, request, reply) {
      const value = await get(name, load);
      const before = packed.get(name);
      let answer = before?.answer;
      if (!answer || before!.value !== value) {
        const text = JSON.stringify(value);
        if (!answer || before!.text !== text) answer = pack(Buffer.from(text), 10);
        packed.set(name, { value, text, answer });
      }
      return sendPacked(await answer, 'application/json; charset=utf-8', request, reply);
    },
    generation: () => generation,
    // A new map, so an answer still loading from before the change is not kept.
    clear() { entries = new Map(); generation += 1; },
  };
};

/** Dates as text, as every visitor's browser gets them. */
export const loadSummaries = async (db: Queryable, rest: string, values: unknown[] = []): Promise<ProductSummary[]> =>
  (await db.query(`SELECT ${SUMMARY_COLUMNS} ${PRODUCT_FROM} ${rest}`, values)).rows
    .map((row) => ({ ...row, created_at: new Date(row.created_at).toISOString() })) as unknown as ProductSummary[];
