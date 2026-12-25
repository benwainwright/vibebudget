import { hasText } from '@budget/core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { log } from '#src/log.ts';
import { BudgetPool, migrateBudget } from './budget-schema.ts';
import type { Database, DatabaseHandle } from './client.ts';
import { convertConditions } from './convert-conditions.ts';
import { databaseProblem, hasLostRace, isPassingProblem, reasonOf } from './problems.ts';
import * as schema from './schema.ts';
import { sharedMigrations } from './shared-migrations.ts';

const FIRST_WAIT_MS = 250;
const SECOND_WAIT_MS = 1000;
const LAST_WAIT_MS = 3000;

export const SETUP_RETRY_MS = [FIRST_WAIT_MS, SECOND_WAIT_MS, LAST_WAIT_MS];

const MOST_CONNECTIONS = 5;
const IDLE_TIMEOUT_MS = 10_000;

export function withSslMode(url: string): string {
  const parsed = new URL(url);
  const mode = parsed.searchParams.get('sslmode');
  if (!hasText(mode) || !['prefer', 'require', 'verify-ca'].includes(mode) || parsed.searchParams.has('uselibpqcompat')) {
    return url;
  }
  parsed.searchParams.set('sslmode', 'verify-full');
  return parsed.href;
}

function openPool(url: string): Pool {
  const pool = new Pool({ connectionString: withSslMode(url), max: MOST_CONNECTIONS, idleTimeoutMillis: IDLE_TIMEOUT_MS });
  pool.on('error', (error) => {
    log.error({ area: 'database', error: error.message }, 'A database connection dropped while idle');
  });
  return pool;
}

async function retrySetUp(setUp: () => Promise<void>, attempt = 0): Promise<void> {
  try {
    await setUp();
  } catch (error) {
    const wait = SETUP_RETRY_MS.at(attempt);
    if (wait === undefined || !(isPassingProblem(error) || hasLostRace(error))) {
      throw databaseProblem(error);
    }
    log.info({ area: 'database', reason: reasonOf(error), waitMs: wait }, 'The database wasn’t ready, so trying again');
    await new Promise((resolve) => setTimeout(resolve, wait));
    await retrySetUp(setUp, attempt + 1);
  }
}

export async function openPostgres(url: string, migrationsFolder: string): Promise<DatabaseHandle> {
  const pool = openPool(url);
  const database = drizzle(pool, { schema });
  try {
    await retrySetUp(async () => {
      await migrate(database, { migrationsFolder });
      await migrate(database, sharedMigrations(migrationsFolder));
    });
  } catch (error) {
    await pool.end();
    throw error;
  }
  await convertConditions(database);
  const openBudget = async (name: string) => {
    const budget = drizzle(new BudgetPool(pool, name) as never, { schema }) as unknown as Database;
    await migrateBudget({ database: budget, name, migrationsFolder });
    return budget;
  };
  return { db: database as unknown as Database, openBudget, close: () => pool.end() };
}
