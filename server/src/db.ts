import pg from 'pg';

// Prices and percents have at most two decimals, well inside what a JS number
// holds exactly enough; all money sums are done in whole paise.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);

export type Row = Record<string, any>;

export interface Queryable {
  query<T extends Row = Row>(sql: string, values?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
}

export interface Db extends Queryable {
  /** Runs `work` in a transaction: all of it is saved, or none of it. */
  tx<T>(work: (client: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** `settings` are extra PostgreSQL options for each connection, e.g. "-c search_path=x". */
export const createDb = (connectionString: string, settings = ''): Db => {
  const pool = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000, options: `-c timezone=UTC -c statement_timeout=20000 ${settings}`.trim() });
  // A dropped idle connection must not take the whole server down.
  pool.on('error', (error) => console.error('Database connection lost', error.message));
  return {
    query: (sql, values) => pool.query(sql, values as any[]) as any,
    async tx(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(client as unknown as Queryable);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
};

export const one = async <T extends Row = Row>(db: Queryable, sql: string, values?: unknown[]): Promise<T | undefined> =>
  (await db.query<T>(sql, values)).rows[0];
