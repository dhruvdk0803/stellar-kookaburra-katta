import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Db } from './db.ts';

const FOLDER = path.resolve(import.meta.dirname, '../migrations');

/** Applies new files from server/migrations in name order, all or nothing. Returns their names. */
export const migrate = (db: Db): Promise<string[]> =>
  db.tx(async (client) => {
    // Two servers starting together must not run the same file twice.
    await client.query('SELECT pg_advisory_xact_lock(724001)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((row) => row.name));
    const files = (await readdir(FOLDER)).filter((name) => name.endsWith('.sql') && !done.has(name)).sort();
    for (const name of files) {
      await client.query(await readFile(path.join(FOLDER, name), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    }
    return files;
  });
