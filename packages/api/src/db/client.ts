import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { join } from 'node:path';
import * as schema from './schema.ts';
import { BudgetPool, budgetPGlite, migrateBudget } from './budget-schema.ts';
import { convertConditions } from './convert-conditions.ts';

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DatabaseHandle {
  db: Database;
  openBudget(name: string): Promise<Database>;
  close(): Promise<void>;
}

export function databaseProblem(error: unknown): Error {
  return new Error(`Couldn’t connect to and set up the database (check DATABASE_URL): ${reasonOf(error)}`, { cause: error });
}

function reasonOf(error: unknown): string {
  const cause = (error as { cause?: { message?: string; code?: string } }).cause;
  return cause?.message || cause?.code || (error as Error).message;
}

export function withSslMode(url: string): string {
  const parsed = new URL(url);
  const mode = parsed.searchParams.get('sslmode');
  if (!mode || !['prefer', 'require', 'verify-ca'].includes(mode) || parsed.searchParams.has('uselibpqcompat')) return url;
  parsed.searchParams.set('sslmode', 'verify-full');
  return parsed.toString();
}

const PASSING_PROBLEMS = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNREFUSED', 'EAI_AGAIN', '57P01', '57P03', '08006', '08001']);

const LOST_RACE = new Set(['23505', '42P06', '42P07', '42701', '42710']);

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

const hasLostRace = (error: unknown) => LOST_RACE.has((error as { cause?: { code?: string } }).cause?.code ?? '');

const sharedMigrations = (migrationsFolder: string) => ({
  migrationsFolder: join(migrationsFolder, 'shared'),
  migrationsTable: '__shared_migrations',
});

const FIRST_WAIT_MS = 250;
const SECOND_WAIT_MS = 1000;
const LAST_WAIT_MS = 3000;

export const SETUP_RETRY_MS = [FIRST_WAIT_MS, SECOND_WAIT_MS, LAST_WAIT_MS];

export async function openDatabase(url: string | undefined, migrationsFolder: string): Promise<DatabaseHandle> {
  if (url && /^postgres(ql)?:\/\//.test(url)) {
    const [{ Pool }, { drizzle }, { migrate }] = await Promise.all([
      import('pg'),
      import('drizzle-orm/node-postgres'),
      import('drizzle-orm/node-postgres/migrator'),
    ]);
    const pool = new Pool({ connectionString: withSslMode(url), max: 5, idleTimeoutMillis: 10_000 });
    pool.on('error', (error) => {
      console.error('A database connection dropped while idle:', error.message);
    });
    const database = drizzle(pool, { schema });
    for (let attempt = 0; ; attempt++) {
      try {
        await migrate(database, { migrationsFolder });
        await migrate(database, sharedMigrations(migrationsFolder));
        break;
      } catch (error) {
        const wait = SETUP_RETRY_MS.at(attempt);
        if (wait === undefined || !(isPassingProblem(error) || hasLostRace(error))) {
          await pool.end();
          throw databaseProblem(error);
        }
        console.info(`The database wasn’t ready (${reasonOf(error)}); trying again in ${String(wait)}ms`);
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
    await convertConditions(database);
    const openBudget = async (name: string) => {
      const budget = drizzle(new BudgetPool(pool, name) as never, { schema }) as unknown as Database;
      await migrateBudget({ database: budget, name, migrationsFolder });
      return budget;
    };
    return { db: database as unknown as Database, openBudget, close: () => pool.end() };
  }

  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
  ]);
  const client = new PGlite(url && url !== 'memory://' ? url : undefined);
  const database = drizzle(client, { schema });
  await migrate(database, { migrationsFolder });
  await migrate(database, sharedMigrations(migrationsFolder));
  await convertConditions(database);
  const openBudget = async (name: string) => {
    const budget = drizzle(budgetPGlite(client, name) as never, { schema }) as unknown as Database;
    await migrateBudget({ database: budget, name, migrationsFolder });
    return budget;
  };
  return { db: database as unknown as Database, openBudget, close: () => client.close() };
}
