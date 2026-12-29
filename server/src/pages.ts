/**
 * Sends finished pages. The website's own code (built for the server) draws the
 * page with data from the database, so people and search engines see it at
 * once; the browser then takes over. If drawing ever fails, the visitor gets
 * the empty page that draws itself in the browser, as before.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FastifyBaseLogger, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { IDEAS } from '../../src/content/ideas.ts';
import { pickNewArrivals, type HomeProductRow } from '../../src/lib/homeCatalog.ts';
import { filtersFromParams, filtersToParams } from '../../src/lib/shopFilters.ts';
import { SITE_ORIGIN } from '../../src/lib/site.ts';
import { pack, PRODUCT_FROM, sendPacked, SUMMARY_COLUMNS, type CatalogCache, type Packed } from './catalog.ts';
import type { Db } from './db.ts';
import type { ShopWindow } from './shopWindow.ts';

/** As the website reads it back in src/lib/serverPage.ts. */
type PageData = { key: unknown[]; data: unknown }[];
interface Drawer {
  serverPage(pathname: string): { path: string; file: string } | undefined;
  render(url: string, data: PageData): Promise<{ html: string; title: string }>;
}
interface ManifestEntry { file: string; imports?: string[] }
interface Product { id: string; name: string; price: number; stock: number; description?: string | null; images: string[]; variants: { price: number }[]; brands: { name: string } }

const KEEP_FOR = 60_000;
const MAX_KEPT = 400;
const escape = (text: string) => text.replace(/[&<>"]/g, (letter) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[letter]!);
/** JSON that can't end the script it stands in. */
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

export const createPages = async ({ webDir, db, cache, shop, log }: { webDir: string; db: Db; cache: CatalogCache; shop: ShopWindow; log: FastifyBaseLogger }) => {
  const indexFile = path.join(webDir, 'index.html');
  if (!existsSync(indexFile)) return null;
  const plain = readFileSync(indexFile, 'utf8');
  const version = /\/assets\/index-[\w-]+\.js/.exec(plain)?.[0] ?? '';

  // The letters are needed on every page, and the browser would otherwise find out last.
  const assets = path.join(webDir, 'assets');
  const fonts = (existsSync(assets) ? readdirSync(assets) : []).filter((name) => /^anek-.*\.woff2$/.test(name))
    .map((name) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/${name}">`).join('');
  // Nothing can be shown without the styles, so they travel inside the page instead of
  // queueing behind photos. Code can wait: the finished page is readable without it.
  const template = plain
    .replace(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/g, (link, name: string) => {
      const file = path.join(webDir, name);
      return existsSync(file) ? `<style>${readFileSync(file, 'utf8').replace(/<\/style/gi, '<\\/style')}</style>` : link;
    })
    .replace(/<script type="module"/g, '<script type="module" fetchpriority="low"')
    .replace(/<link rel="modulepreload"/g, '<link rel="modulepreload" fetchpriority="low"')
    .replace('</head>', () => `${fonts}</head>`);
  const shell = await pack(Buffer.from(template), 10);

  const manifestFile = path.join(webDir, '.vite', 'manifest.json');
  const manifest: Record<string, ManifestEntry> = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
  /** Asks for a page's code straight away instead of one piece after another. */
  const codeOf = (file: string): string => {
    const found = new Set<string>();
    const visit = (key: string) => {
      const entry = manifest[key];
      if (!entry || found.has(entry.file)) return;
      found.add(entry.file);
      entry.imports?.forEach(visit);
    };
    visit(file);
    return [...found].filter((name) => name.endsWith('.js') && !template.includes(name)).map((name) => `<link rel="modulepreload" fetchpriority="low" crossorigin href="/${name}">`).join('');
  };

  const drawerFile = path.resolve(webDir, '..', 'dist-server', 'entry-server.js');
  let drawer: Drawer | null = null;
  try { if (existsSync(drawerFile)) drawer = await import(pathToFileURL(drawerFile).href); } catch (error) { log.error({ err: error }, 'Pages can only be drawn in the browser'); }

  const productRows = async (where: string, values: unknown[]) => (await db.query(`SELECT p.*, ${SUMMARY_COLUMNS} ${PRODUCT_FROM} WHERE p.is_active AND ${where}`, values)).rows;

  /** Everything a page shows, under the names the website looks it up by. */
  const dataFor = async (pattern: string, url: URL): Promise<{ data: PageData; product?: Product; missing?: boolean }> => {
    const [cards, brands, categories] = await Promise.all([shop.categoryCards(), shop.brandCards(), shop.categories()]);
    const data: PageData = [{ key: ['category-cards'], data: cards }, { key: ['brand-cards'], data: brands }, { key: ['categories'], data: categories }];
    if (pattern === '/') {
      const recent = pickNewArrivals(await shop.recent() as HomeProductRow[], 10);
      data.push({ key: ['new-arrivals'], data: recent.map((row) => ({ ...row, images: row.images?.slice(0, 1), variants: row.variants?.map((variant) => ({ ...variant, image: undefined })) })) });
    }
    if (pattern === '/shop') {
      const query = filtersToParams(filtersFromParams(url.searchParams)).toString();
      data.push({ key: ['shop-start', query], data: await shop.shopStart(new URLSearchParams(query)) });
    }
    if (pattern === '/ideas') {
      const ids = new Set(IDEAS.flatMap((group) => group.ideas.map((idea) => idea.product)));
      data.push({ key: ['ideas'], data: (await shop.catalog()).filter((product) => ids.has(product.id)).map((product) => ({ ...product, images: product.images?.slice(0, 1), variants: product.variants?.map((variant) => ({ ...variant, image: undefined })) })) });
    }
    if (pattern === '/product/:id') {
      const id = decodeURIComponent(url.pathname.split('/')[2] ?? '');
      const product = z.uuid().safeParse(id).success ? (await productRows('p.id = $1', [id]))[0] as unknown as Product | undefined : undefined;
      data.push({ key: ['product', id], data: product ?? null });
      if (!product) return { data, missing: true };
      const [related, reviews] = await Promise.all([
        db.query(`SELECT ${SUMMARY_COLUMNS} ${PRODUCT_FROM} WHERE p.is_active AND p.id <> $1 AND p.category_id = (SELECT category_id FROM products WHERE id = $1) ORDER BY p.created_at DESC, p.id LIMIT 5`, [id]),
        db.query('SELECT id, product_id, rating, comment, created_at FROM reviews WHERE product_id = $1 ORDER BY created_at DESC LIMIT 200', [id]),
      ]);
      data.push({ key: ['related', id], data: related.rows }, { key: ['reviews', id], data: reviews.rows });
      return { data, product };
    }
    return { data };
  };

  /** Title, summary and picture, for search results and for links shared on WhatsApp. */
  const headFor = (title: string, address: string, product?: Product): string => {
    const usual = /<meta name="description" content="([^"]*)"/.exec(template)?.[1] ?? '';
    const photo = product?.images.find((image) => image.startsWith('/')) ?? '/images/home/photo/lock.webp';
    const text = product ? escape((product.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 155) || `Buy ${product.name} from Katta Interiors, Jaipur. Free shipping on every order.`) : usual;
    const prices = product ? [Number(product.price), ...product.variants.map((variant) => Number(variant.price))].filter((price) => price > 0) : [];
    return [
      `<title>${escape(title)}</title>`,
      `<meta name="description" content="${text}" />`,
      `<link rel="canonical" href="${escape(SITE_ORIGIN + address)}" />`,
      `<meta property="og:type" content="${product ? 'product' : 'website'}" /><meta property="og:site_name" content="Katta Interiors" />`,
      `<meta property="og:title" content="${escape(title)}" /><meta property="og:description" content="${text}" />`,
      `<meta property="og:url" content="${escape(SITE_ORIGIN + address)}" /><meta property="og:image" content="${escape(SITE_ORIGIN + photo)}" />`,
      product && prices.length ? `<script type="application/ld+json">${inScript({
        '@context': 'https://schema.org', '@type': 'Product', name: product.name, image: product.images.slice(0, 4).map((image) => (image.startsWith('/') ? SITE_ORIGIN + image : image)),
        brand: { '@type': 'Brand', name: product.brands.name }, ...(product.description ? { description: product.description.slice(0, 500) } : {}),
        offers: { '@type': 'AggregateOffer', priceCurrency: 'INR', lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: Math.max(1, product.variants.length), availability: `https://schema.org/${Number(product.stock) > 0 ? 'InStock' : 'OutOfStock'}`, url: SITE_ORIGIN + address },
      })}</script>` : '',
    ].join('');
  };

  interface Page { answer: Packed; status: number }
  const draw = async (pattern: string, file: string, url: URL, address: string): Promise<Page> => {
    const { data, product, missing } = await dataFor(pattern, url);
    // The browser gets this text back, so the server draws from the same thing, dates included.
    const sent = inScript(data);
    const { html, title } = await drawer!.render(address, JSON.parse(sent));
    const page = template
      .replace(/<title>.*?<\/title>/s, '').replace(/\s*<meta name="description"[^>]*>/, () => headFor(title, address, product))
      .replace('</head>', () => `${codeOf(file)}</head>`)
      .replace('<div id="root"></div>', () => `<div id="root">${html}</div><script type="application/json" id="page-data">${sent}</script>`);
    return { answer: await pack(Buffer.from(page), 5), status: missing ? 404 : 200 };
  };

  let kept = new Map<string, { until: number; page: Promise<Page> }>();
  let madeFor = cache.generation();

  return {
    version,
    async send(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
      const url = new URL(request.url, SITE_ORIGIN);
      const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
      const route = drawer?.serverPage(pathname);
      const usual = () => sendPacked(shell, 'text/html; charset=utf-8', request, reply);
      if (!route) return usual();

      // Advertising tags and the like don't make it a different page.
      const query = route.path === '/shop' ? filtersToParams(filtersFromParams(url.searchParams)).toString() : '';
      const address = pathname + (query ? `?${query}` : '');
      if (address.length > 600) return usual();
      if (madeFor !== cache.generation()) { kept = new Map(); madeFor = cache.generation(); }
      let stored = kept.get(address);
      if (!stored || stored.until < Date.now()) {
        const current = kept;
        const page = draw(route.path, route.file, new URL(address, SITE_ORIGIN), address);
        stored = { until: Date.now() + KEEP_FOR, page };
        current.delete(address);
        current.set(address, stored);
        if (current.size > MAX_KEPT) current.delete(current.keys().next().value!);
        page.catch(() => { if (current.get(address)?.page === page) current.delete(address); });
      }
      try {
        const { answer, status } = await stored.page;
        return sendPacked(answer, 'text/html; charset=utf-8', request, reply.code(status));
      } catch (error) {
        request.log.error({ err: error }, 'The page could not be drawn; the browser will do it');
        return usual();
      }
    },
  };
};
