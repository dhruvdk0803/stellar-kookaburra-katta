import multipart from '@fastify/multipart';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { validateRandomDiscountInput } from '../../../src/lib/randomDiscountForm.ts';
import { read, requireAdmin, requireUser, type Routes } from '../context.ts';
import { one, type Queryable } from '../db.ts';
import { fromDatabase, HttpError, notFound } from '../errors.ts';
import { fileProductImages, fileSingleImage, MAX_IMAGE_BYTES, MEDIA_FOLDERS, saveUpload } from '../media.ts';

const Id = z.object({ id: z.uuid() });
const twoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
const Price = z.number().positive('Enter a price above zero.').max(10_000_000).refine(twoDecimals, 'Use at most two decimals.');
// Our own files, or a full web address. Anything else (javascript:, data:) is refused.
const ImageUrl = z.string().trim().max(2000).regex(/^(https?:\/\/|\/(?!\/))\S+$/, 'This image link is not valid.');
const Slug = z.string().trim().toLowerCase().min(1, 'Enter a web address.').max(120).regex(/^\S+$/, 'Web addresses can’t contain spaces.');
const Name = z.string().trim().min(1, 'Enter a name.').max(300);
const Order = z.int().min(-10_000).max(10_000);

const Product = z.object({
  name: Name,
  brand_id: z.uuid('Choose a brand.'),
  category_id: z.uuid('Choose a category.'),
  price: Price,
  description: z.string().max(20_000).nullish(),
  stock: z.int().min(0).max(1_000_000),
  is_active: z.boolean(),
  images: z.array(ImageUrl).max(50),
  variants: z.array(z.looseObject({ label: z.string().trim().min(1).max(200), price: Price })).max(200),
  specs: z.record(z.string().max(200), z.unknown()),
  return_policy: z.string().max(4000).nullable().optional(),
  replacement_policy: z.string().max(4000).nullable().optional(),
});
const Category = z.object({ name: Name, slug: Slug, parent_id: z.uuid().nullable(), image_url: ImageUrl.nullable(), display_order: Order });
const Brand = z.object({ name: Name, slug: Slug, logo_url: ImageUrl.nullable(), display_order: Order });

const JSON_COLUMNS = new Set(['variants', 'specs']);
type Table = 'products' | 'categories' | 'brands';

/** Column names come only from the checked shapes above, never from the request. */
const columnsOf = (values: Record<string, unknown>) => {
  const entries = Object.entries(values).filter(([, value]) => value !== undefined);
  return { names: entries.map(([name]) => name), values: entries.map(([name, value]) => (JSON_COLUMNS.has(name) ? JSON.stringify(value) : value)) };
};
const insert = async (db: Queryable, table: Table, input: Record<string, unknown>): Promise<string> => {
  const { names, values } = columnsOf(input);
  return (await one(db, `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map((_, index) => `$${index + 1}`).join(', ')}) RETURNING id`, values))!.id;
};
const update = async (db: Queryable, table: Table, id: string, input: Record<string, unknown>, what: string) => {
  const { names, values } = columnsOf(input);
  const { rowCount } = await db.query(`UPDATE ${table} SET ${names.map((name, index) => `${name} = $${index + 2}`).join(', ')} WHERE id = $1`, [id, ...values]);
  if (!rowCount) throw notFound(what);
};

export const adminRoutes: Routes = async (app, { db, catalog, config }) => {
  app.addHook('onRequest', requireAdmin);
  await app.register(multipart, { limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 2 } });

  /** Saves the change and who made it together, then refreshes the shop window. */
  const change = async <T>(request: FastifyRequest, action: string, entityId: string | null, details: unknown, work: (client: Queryable) => Promise<T>): Promise<T> => {
    const result = await db.tx(async (client) => {
      const value = await work(client);
      await client.query('INSERT INTO admin_log (user_id, action, entity_id, details) VALUES ($1, $2, $3, $4)',
        [requireUser(request).id, action, entityId ?? (typeof value === 'string' ? value : null), details === undefined ? null : JSON.stringify(details)]);
      return value;
    });
    catalog.clear();
    return result;
  };
  const idOf = (request: FastifyRequest) => read(Id, request.params).id;

  // ---------------------------------------------------------------- products
  app.get('/products', async () =>
    (await db.query(`SELECT p.*, CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('name', c.name) END AS categories, jsonb_build_object('name', b.name, 'slug', b.slug) AS brands
      FROM products p JOIN brands b ON b.id = p.brand_id LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.created_at DESC, p.id DESC`)).rows);

  app.post('/products', async (request, reply) => {
    const input = read(Product, request.body);
    return reply.code(201).send({ id: await change(request, 'product.create', null, { name: input.name, price: input.price }, async (client) => {
      const id = await insert(client, 'products', input);
      await fileProductImages(client, config.DATA_DIR, id);
      return id;
    }) });
  });
  app.put('/products/:id', async (request) => {
    const id = idOf(request);
    const input = read(Product, request.body);
    await change(request, 'product.update', id, { name: input.name, price: input.price, stock: input.stock, is_active: input.is_active }, async (client) => {
      await update(client, 'products', id, input, 'This product');
      await fileProductImages(client, config.DATA_DIR, id);
    });
    return { id };
  });
  app.patch('/products/:id/live', async (request) => {
    const id = idOf(request);
    const { is_active } = read(z.object({ is_active: z.boolean() }), request.body);
    await change(request, is_active ? 'product.show' : 'product.hide', id, undefined, (client) => update(client, 'products', id, { is_active }, 'This product'));
    return { id };
  });
  app.delete('/products/:id', async (request) => {
    const id = idOf(request);
    await db.tx(async (client) => {
      const row = await one(client, 'DELETE FROM products WHERE id = $1 RETURNING name', [id]);
      if (!row) throw notFound('This product');
      await client.query('INSERT INTO admin_log (user_id, action, entity_id, details) VALUES ($1, $2, $3, $4)', [requireUser(request).id, 'product.delete', id, JSON.stringify(row)]);
    });
    catalog.clear();
    return { id };
  });

  // The CSV import sends batches and retries failed ones row by row, so it needs
  // the database's own error code, and a batch must be saved whole or not at all.
  app.post('/products/bulk', { bodyLimit: 8 * 1024 * 1024 }, async (request) => {
    const input = read(z.array(Product).min(1).max(200), request.body);
    try {
      await change(request, 'product.import', null, { count: input.length }, async (client) => { for (const product of input) await insert(client, 'products', product); });
      return { error: null };
    } catch (error) {
      const known = fromDatabase(error);
      if (!(known instanceof HttpError)) throw error;
      return { error: { message: known.message, code: String((error as { code?: unknown }).code ?? '') } };
    }
  });

  // -------------------------------------------------------------- categories
  app.get('/categories', async () =>
    (await db.query(`SELECT c.*, CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object('name', p.name) END AS parent
      FROM categories c LEFT JOIN categories p ON p.id = c.parent_id ORDER BY c.created_at DESC, c.id`)).rows);

  app.post('/categories', async (request, reply) => {
    const input = read(Category, request.body);
    return reply.code(201).send({ id: await change(request, 'category.create', null, input, async (client) => {
      const id = await insert(client, 'categories', input);
      await fileSingleImage(client, config.DATA_DIR, 'categories', id);
      return id;
    }) });
  });
  app.put('/categories/:id', async (request) => {
    const id = idOf(request);
    const input = read(Category, request.body);
    await change(request, 'category.update', id, input, async (client) => {
      if (input.parent_id) {
        // Two people moving categories at once must not be able to build a loop together.
        await client.query('SELECT pg_advisory_xact_lock(724002)');
        const loop = await one(client,
          `WITH RECURSIVE up AS (
             SELECT id, parent_id FROM categories WHERE id = $1 UNION SELECT c.id, c.parent_id FROM categories c JOIN up ON c.id = up.parent_id
           ) SELECT 1 FROM up WHERE id = $2`, [input.parent_id, id]);
        if (loop) throw new HttpError(400, 'A category can’t sit under itself or one of its own subcategories.');
      }
      await update(client, 'categories', id, input, 'This category');
      await fileSingleImage(client, config.DATA_DIR, 'categories', id);
    });
    return { id };
  });
  app.delete('/categories/:id', async (request) => {
    const id = idOf(request);
    await change(request, 'category.delete', id, undefined, async (client) => {
      if (!(await client.query('DELETE FROM categories WHERE id = $1', [id])).rowCount) throw notFound('This category');
    });
    return { id };
  });

  // ------------------------------------------------------------------ brands
  app.get('/brands', async () => (await db.query('SELECT * FROM brands ORDER BY display_order, name')).rows);
  app.post('/brands', async (request, reply) => {
    const input = read(Brand, request.body);
    return reply.code(201).send({ id: await change(request, 'brand.create', null, input, async (client) => {
      const id = await insert(client, 'brands', input);
      await fileSingleImage(client, config.DATA_DIR, 'brands', id);
      return id;
    }) });
  });
  app.put('/brands/:id', async (request) => {
    const id = idOf(request);
    const input = read(Brand, request.body);
    await change(request, 'brand.update', id, input, async (client) => {
      await update(client, 'brands', id, input, 'This brand');
      await fileSingleImage(client, config.DATA_DIR, 'brands', id);
    });
    return { id };
  });
  app.delete('/brands/:id', async (request) => {
    const id = idOf(request);
    const name = (await one(db, 'SELECT name FROM brands WHERE id = $1', [id]))?.name;
    const result = await change(request, 'brand.delete', id, { name }, (client) => one(client, 'SELECT * FROM delete_brand_catalog($1)', [id]));
    return { products: result!.deleted_products, categories: result!.deleted_categories };
  });

  // ------------------------------------------------------ orders and customers
  app.get('/orders', async () =>
    (await db.query(`SELECT o.*, u.name AS "customerName",
        (SELECT coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'quantity', i.quantity, 'price', i.price, 'variant_label', i.variant_label,
          'product_name_snapshot', i.product_name_snapshot, 'product_image_snapshot', i.product_image_snapshot) ORDER BY i.product_name_snapshot, i.id), '[]')
         FROM order_items i WHERE i.order_id = o.id) AS order_items
      FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC, o.id DESC`)).rows);

  app.patch('/orders/:id/status', async (request) => {
    const id = idOf(request);
    const { status } = read(z.object({ status: z.enum(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']) }), request.body);
    await change(request, 'order.status', id, { status }, async (client) => {
      if (!(await client.query('UPDATE orders SET status = $2 WHERE id = $1', [id, status])).rowCount) throw notFound('This order');
    });
    return { id, status };
  });

  app.get('/customers', async () => (await db.query('SELECT id, email, name, phone, role, created_at FROM users ORDER BY created_at DESC, id')).rows);

  // --------------------------------------------------------------- discounts
  app.get('/discounts', async () => one(db, 'SELECT enabled, min_percent, max_percent FROM discount_settings WHERE id = 1'));
  app.put('/discounts', async (request) => {
    const input = read(z.object({ enabled: z.boolean(), min_percent: z.number(), max_percent: z.number() }), request.body);
    const checked = validateRandomDiscountInput({ min: String(input.min_percent), max: String(input.max_percent) });
    if (checked.ok === false) throw new HttpError(400, checked.error);
    await change(request, 'discount.update', null, input, (client) =>
      client.query('UPDATE discount_settings SET enabled = $1, min_percent = $2, max_percent = $3, updated_at = now() WHERE id = 1', [input.enabled, checked.min_percent, checked.max_percent]));
    return { enabled: input.enabled, min_percent: checked.min_percent, max_percent: checked.max_percent };
  });

  // ----------------------------------------------------------------- uploads
  app.post('/uploads/:folder', { bodyLimit: MAX_IMAGE_BYTES + 100_000 }, async (request, reply) => {
    const { folder } = read(z.object({ folder: z.enum(MEDIA_FOLDERS) }), request.params);
    const file = await request.file();
    if (!file) throw new HttpError(400, 'Choose an image first.');
    const bytes = await file.toBuffer().catch(() => { throw new HttpError(413, 'The image must be smaller than 10 MB.'); });
    return reply.code(201).send({ url: await saveUpload(db, config.DATA_DIR, folder, bytes) });
  });
};
