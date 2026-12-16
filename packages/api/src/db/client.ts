import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema.ts';

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DatabaseHandle {
  db: Database;
  close(): Promise<void>;
}

/**
 * Drizzle reports every failure as "Failed query: …" and keeps the database's
 * own reason (a wrong password, a host it can't reach) in `cause`. This puts
 * that reason in the message, so the logs say what to fix.
 */
export function databaseProblem(error: unknown): Error {
  const cause = (error as { cause?: { message?: string; code?: string } }).cause;
  const reason = cause?.message || cause?.code || (error as Error).message;
  return new Error(`Couldn’t connect to and set up the database (check DATABASE_URL): ${reason}`, { cause: error });
}

/**
 * Opens the database named by `url`:
 *
 * - `postgres://` or `postgresql://` connects to a real Postgres server, such
 *   as Neon serverless Postgres when deployed to Vercel.
 * - `memory://` (or no url) uses an in-memory embedded Postgres (PGlite).
 * - Anything else is treated as a directory for an on-disk embedded Postgres,
 *   which is what local development uses, so there is no database to install.
 *
 * Pending migrations from `migrationsFolder` are applied before it returns.
 */
export async function openDatabase(url: string | undefined, migrationsFolder: string): Promise<DatabaseHandle> {
  if (url && /^postgres(ql)?:\/\//.test(url)) {
    const [{ Pool }, { drizzle }, { migrate }] = await Promise.all([
      import('pg'),
      import('drizzle-orm/node-postgres'),
      import('drizzle-orm/node-postgres/migrator'),
    ]);
    const pool = new Pool({ connectionString: url, max: 5 });
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder }).catch(async (error: unknown) => {
      await pool.end();
      throw databaseProblem(error);
    });
    return { db: db as unknown as Database, close: () => pool.end() };
  }

  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
  ]);
  const client = new PGlite(url && url !== 'memory://' ? url : undefined);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return { db: db as unknown as Database, close: () => client.close() };
}
