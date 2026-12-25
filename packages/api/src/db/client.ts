import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { join } from 'node:path';
import * as schema from './schema.ts';
import { BudgetPool, budgetPGlite, migrateBudget } from './budget-schema.ts';
import { convertConditions } from './convert-conditions.ts';

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DatabaseHandle {
  /** The first person's budget, and what's shared by everyone. */
  db: Database;
  /** Another person's budget, kept in the schema named: created if it's new, and brought up to date. */
  openBudget(name: string): Promise<Database>;
  close(): Promise<void>;
}

/**
 * Drizzle reports every failure as "Failed query: …" and keeps the database's
 * own reason (a wrong password, a host it can't reach) in `cause`. This puts
 * that reason in the message, so the logs say what to fix.
 */
export function databaseProblem(error: unknown): Error {
  return new Error(`Couldn’t connect to and set up the database (check DATABASE_URL): ${reasonOf(error)}`, { cause: error });
}

/** The database's own reason for a failure, rather than Drizzle's "Failed query: …". */
function reasonOf(error: unknown): string {
  const cause = (error as { cause?: { message?: string; code?: string } }).cause;
  return cause?.message || cause?.code || (error as Error).message;
}

/**
 * The pg driver treats sslmode prefer, require and verify-ca as verify-full,
 * and warns on every cold start that this will change. Saying verify-full
 * keeps how it connects now (Neon's certificates verify) without the warning.
 */
export function withSslMode(url: string): string {
  const parsed = new URL(url);
  const mode = parsed.searchParams.get('sslmode');
  if (!mode || !['prefer', 'require', 'verify-ca'].includes(mode) || parsed.searchParams.has('uselibpqcompat')) return url;
  parsed.searchParams.set('sslmode', 'verify-full');
  return parsed.toString();
}

/** Codes for a connection that dropped or wasn't ready, which trying again can fix. */
const PASSING_PROBLEMS = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNREFUSED', 'EAI_AGAIN', '57P01', '57P03', '08006', '08001']);

/**
 * Codes for making something that's just been made: another copy of the app
 * started at the same moment, and applied the migrations first.
 */
const LOST_RACE = new Set(['23505', '42P06', '42P07', '42701', '42710']);

/** Whether a failure is the connection dropping rather than something wrong with the database. */
export function isPassingProblem(error: unknown): boolean {
  for (
    let current = error as { code?: string; message?: string; cause?: unknown } | undefined;
    current;
    current = current.cause as typeof current
  ) {
    if (current.code && PASSING_PROBLEMS.has(current.code)) return true;
    if (/Connection terminated|timeout exceeded when trying to connect/i.test(current.message ?? '')) return true;
  }
  return false;
}

const lostRace = (error: unknown) => LOST_RACE.has((error as { cause?: { code?: string } }).cause?.code ?? '');

/** What isn't part of a budget has migrations of its own, and its own record of them. */
const sharedMigrations = (migrationsFolder: string) => ({
  migrationsFolder: join(migrationsFolder, 'shared'),
  migrationsTable: '__shared_migrations',
});

const FIRST_WAIT_MS = 250;
const SECOND_WAIT_MS = 1000;
const LAST_WAIT_MS = 3000;

/** How long to wait before each further try at setting up the database. */
export const SETUP_RETRY_MS = [FIRST_WAIT_MS, SECOND_WAIT_MS, LAST_WAIT_MS];

/**
 * Opens the database named by `url`:
 *
 * - `postgres://` or `postgresql://` connects to a real Postgres server, such
 *   as Neon serverless Postgres when deployed to Vercel.
 * - `memory://` (or no url) uses an in-memory embedded Postgres (PGlite).
 * - Anything else is treated as a directory for an on-disk embedded Postgres,
 *   which is what local development uses, so there is no database to install.
 *
 * This is the database as a whole, and the first person's budget; `openBudget`
 * gives anyone else's (see budget-schema.ts).
 *
 * Pending migrations from `migrationsFolder` are applied before it returns, and
 * rules and schedules from before the query language are converted to it.
 * A connection that drops while doing so (as Neon's can when it's waking up)
 * is tried again a few times before giving up.
 */
export async function openDatabase(url: string | undefined, migrationsFolder: string): Promise<DatabaseHandle> {
  if (url && /^postgres(ql)?:\/\//.test(url)) {
    const [{ Pool }, { drizzle }, { migrate }] = await Promise.all([
      import('pg'),
      import('drizzle-orm/node-postgres'),
      import('drizzle-orm/node-postgres/migrator'),
    ]);
    // Idle connections close well before Neon's proxy would cut them, so a function that sat
    // frozen between requests doesn't pick up one that's gone. One that drops while idle is
    // logged rather than crashing the process; the pool opens another when it's next needed.
    const pool = new Pool({ connectionString: withSslMode(url), max: 5, idleTimeoutMillis: 10_000 });
    pool.on('error', (error) => {
      console.error('A database connection dropped while idle:', error.message);
    });
    const db = drizzle(pool, { schema });
    for (let attempt = 0; ; attempt++) {
      try {
        await migrate(db, { migrationsFolder });
        await migrate(db, sharedMigrations(migrationsFolder));
        break;
      } catch (error) {
        const wait = SETUP_RETRY_MS[attempt];
        if (wait === undefined || !(isPassingProblem(error) || lostRace(error))) {
          await pool.end();
          throw databaseProblem(error);
        }
        // Usual on a cold start, while Neon wakes up, so it's not a warning.
        console.info(`The database wasn’t ready (${reasonOf(error)}); trying again in ${String(wait)}ms`);
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
    await convertConditions(db);
    const openBudget = async (name: string) => {
      const budget = drizzle(new BudgetPool(pool, name) as never, { schema }) as unknown as Database;
      await migrateBudget(budget, name, migrationsFolder);
      return budget;
    };
    return { db: db as unknown as Database, openBudget, close: () => pool.end() };
  }

  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
  ]);
  const client = new PGlite(url && url !== 'memory://' ? url : undefined);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  await migrate(db, sharedMigrations(migrationsFolder));
  await convertConditions(db);
  const openBudget = async (name: string) => {
    const budget = drizzle(budgetPGlite(client, name) as never, { schema }) as unknown as Database;
    await migrateBudget(budget, name, migrationsFolder);
    return budget;
  };
  return { db: db as unknown as Database, openBudget, close: () => client.close() };
}
