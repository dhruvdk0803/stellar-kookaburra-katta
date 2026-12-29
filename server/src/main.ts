import { buildApp } from './app.ts';
import { createCatalogCache } from './catalog.ts';
import { loadConfig } from './config.ts';
import { createDb } from './db.ts';
import { clearInbox } from './media.ts';
import { migrate } from './migrate.ts';
import { createGoogle, createMailer, createOwnerAlert, createRazorpay } from './services.ts';

const config = loadConfig();
const db = createDb(config.DATABASE_URL);
try {
  const applied = await migrate(db);
  if (applied.length) console.log(`Database updated: ${applied.join(', ')}`);
} catch (error) {
  console.error(`The database could not be reached or updated: ${error instanceof Error ? error.message : error}`);
  if (config.NODE_ENV !== 'production') console.error('Is PostgreSQL running? Start it with: npm run pg:start');
  process.exit(1);
}

const context = {
  config, db, catalog: createCatalogCache(),
  razorpay: createRazorpay(config), ownerAlert: createOwnerAlert(config), mail: createMailer(config), google: createGoogle(config),
};
const app = await buildApp(context);
await app.listen({ host: config.HOST, port: config.PORT });
console.log(`Katta server is running at http://${config.HOST}:${config.PORT}`);
const off = [!context.razorpay && 'Razorpay', !context.ownerAlert && 'WhatsApp alerts', !context.google && 'Google sign-in', !config.SMTP_URL && 'email sending'].filter(Boolean);
if (off.length) console.log(`Not set up yet: ${off.join(', ')}. See server/.env.example.`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    // Let requests in progress, such as an order, finish first.
    await app.close();
    await db.close();
    process.exit(0);
  });
}

// Old sessions, unused links and abandoned uploads are cleared once a day.
const tidy = () => db.query('DELETE FROM sessions WHERE expires_at < now()').then(() => db.query('DELETE FROM email_tokens WHERE expires_at < now()')).then(() => clearInbox(db, config.DATA_DIR)).catch((error) => console.error('Clean-up failed', error.message));
setInterval(tidy, 86_400_000).unref();
