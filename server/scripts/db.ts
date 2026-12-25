// npm run db migrate | seed | reset
// The local database only: "reset" refuses to touch anything else.
import pg from 'pg';
import { createDb } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is missing. Copy server/.env.example to server/.env.');
const command = process.argv[2];
const target = new URL(url);
const name = target.pathname.slice(1);

const onServer = async (sql: (client: pg.Client) => Promise<void>) => {
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString: admin.href });
  await client.connect();
  try { await sql(client); } finally { await client.end(); }
};
const ensureDatabase = (database: string) => onServer(async (client) => {
  const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
  if (!rowCount) { await client.query(`CREATE DATABASE ${pg.escapeIdentifier(database)}`); console.log(`Created database ${database}.`); }
});

if (command === 'reset') {
  if (!['127.0.0.1', 'localhost'].includes(target.hostname) || !/_(dev|test)$/.test(name)) throw new Error(`Refusing to reset ${name} on ${target.hostname}.`);
  await onServer(async (client) => { await client.query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(name)} WITH (FORCE)`); });
  console.log(`Removed database ${name}.`);
}
if (command === 'migrate' || command === 'seed' || command === 'reset') {
  await ensureDatabase(name);
  const db = createDb(url);
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied ${applied.join(', ')}.` : 'Tables are up to date.');
    if (command === 'seed') await (await import('./seed.ts')).seed(db);
  } finally { await db.close(); }
} else {
  console.error('Usage: npm run db migrate | seed | reset');
  process.exit(1);
}
