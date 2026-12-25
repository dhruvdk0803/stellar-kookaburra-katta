// Fills a local database with the shop's public catalogue (read-only, the same
// data any visitor's browser receives), two sign-ins and made-up orders.
import type { Db, Queryable } from '../src/db.ts';
import { hashPassword } from '../src/passwords.ts';

const SOURCE = 'https://jcqqepifotecmrjdyeup.supabase.co/rest/v1';
// The website's public browser key. It can only read what visitors can.
const PUBLIC_KEY = process.env.SEED_SUPABASE_PUBLIC_KEY ?? '';

const readTable = async (table: string): Promise<Record<string, any>[]> => {
  const rows: Record<string, any>[] = [];
  for (let from = 0; ; from += 1000) {
    const response = await fetch(`${SOURCE}/${table}?select=*&order=id&offset=${from}&limit=1000`, { headers: { apikey: PUBLIC_KEY, authorization: `Bearer ${PUBLIC_KEY}` } });
    if (!response.ok) throw new Error(`Could not read ${table}: ${response.status}`);
    const page = (await response.json()) as Record<string, any>[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
};
const load = (client: Queryable, table: string, columns: string[], rows: unknown[]) =>
  client.query(`INSERT INTO ${table} (${columns.join(', ')}) SELECT ${columns.join(', ')} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb) ON CONFLICT (id) DO NOTHING`, [JSON.stringify(rows)]);

export const seed = async (db: Db) => {
  const [{ rows: [{ products: existing }] }, { rows: [{ orders: existingOrders }] }] = await Promise.all([
    db.query('SELECT count(*)::int AS products FROM products'), db.query('SELECT count(*)::int AS orders FROM orders'),
  ]);
  if (existing) console.log(`Products are already loaded (${existing}).`);
  else {
    if (!PUBLIC_KEY) throw new Error('SEED_SUPABASE_PUBLIC_KEY is missing from server/.env.');
    const [brands, categories, products] = await Promise.all(['brands', 'categories', 'products'].map(readTable));
    await db.tx(async (client) => {
      await load(client, 'brands', ['id', 'name', 'slug', 'logo_url', 'display_order', 'is_active', 'created_at'], brands!);
      await load(client, 'categories', ['id', 'name', 'slug', 'image_url', 'display_order', 'created_at'], categories!);
      await client.query('UPDATE categories c SET parent_id = s.parent_id FROM jsonb_populate_recordset(NULL::categories, $1::jsonb) s WHERE s.id = c.id AND s.parent_id IS NOT NULL', [JSON.stringify(categories)]);
      await load(client, 'products', ['id', 'name', 'description', 'price', 'image_url', 'images', 'category_id', 'brand_id', 'stock', 'is_active', 'variants', 'specs', 'return_policy', 'replacement_policy', 'created_at'],
        products!.map((row) => ({ ...row, images: row.images ?? [], variants: row.variants ?? [], specs: row.specs ?? {}, stock: Math.max(0, row.stock ?? 0) })));
    });
    console.log(`Loaded ${brands!.length} brands, ${categories!.length} categories and ${products!.length} products.`);
  }

  const people: string[] = [];
  for (const [kind, role, name] of [['ADMIN', 'admin', 'Local Admin'], ['CUSTOMER', 'customer', 'Test Customer']] as const) {
    const email = process.env[`SEED_${kind}_EMAIL`], password = process.env[`SEED_${kind}_PASSWORD`];
    if (!email || !password) continue;
    const { rows } = await db.query(
      `INSERT INTO users (email, password_hash, name, phone, role, email_verified_at) VALUES ($1, $2, $3, '9900000000', $4, now())
       ON CONFLICT (email) DO UPDATE SET password_hash = excluded.password_hash, role = excluded.role RETURNING id`, [email.toLowerCase(), await hashPassword(password), name, role]);
    people.push(rows[0]!.id);
  }
  console.log(people.length ? 'Local sign-ins are ready. Emails and passwords are in server/.env.' : 'No local sign-ins: set the SEED_ values in server/.env.');

  if (!existingOrders && people[1]) {
    const statuses = ['delivered', 'delivered', 'shipped', 'processing', 'confirmed', 'cancelled', 'pending', 'pending'];
    const { rows: picks } = await db.query('SELECT id, price FROM products WHERE is_active AND stock > 20 ORDER BY md5(id::text) LIMIT 16');
    for (const [index, status] of statuses.entries()) {
      const items = picks.slice(index * 2, index * 2 + 2).map((row, at) => ({ product_id: row.id, quantity: at + 1 + (index % 3), price: row.price, variant_label: null }));
      const subtotal = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;
      const { rows: [order] } = await db.query('SELECT place_upi_on_delivery_order($1, $2, $3, $4, $5, 0, 0, 0, $5, NULL, NULL, NULL) AS id',
        [people[1], 'Test Customer, Shop 12, MI Road, Jaipur, Rajasthan 302001', '9900000000', JSON.stringify(items), subtotal]);
      if (status !== 'pending') await db.query('UPDATE orders SET status = $2 WHERE id = $1', [order!.id, status]);
      await db.query('UPDATE orders SET created_at = now() - make_interval(hours => $2) WHERE id = $1', [order!.id, (statuses.length - index) * 31]);
    }
    console.log(`Added ${statuses.length} made-up orders.`);
  }
};
