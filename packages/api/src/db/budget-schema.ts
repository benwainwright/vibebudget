import { sql } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { PGlite, Transaction as PGliteTransaction } from '@electric-sql/pglite';
import type { Pool, PoolClient } from 'pg';
import type { Database } from './client.ts';

/**
 * Each person's budget has a Postgres schema of its own, holding every table
 * in schema.ts. The first person's is Postgres's own `public`, where the app
 * kept its only budget before there were others, so theirs never had to move.
 *
 * The queries don't say which schema they mean: Postgres looks for a table in
 * the `search_path`. So a query can't reach another person's budget by
 * leaving something out. It's set for one database transaction at a time, as
 * connections are shared, both here and by Neon's connection pooler.
 */

/** Only names like these are ever put in SQL, or dropped. */
const NAME = /^budget_[0-9a-f]{32}$/;

function checked(name: string): string {
  if (!NAME.test(name)) throw new Error(`“${name}” isn’t the name of a budget’s schema`);
  return name;
}

/** The schema of a new person's budget. */
export const budgetSchemaName = (userId: string) => checked(`budget_${userId.replaceAll('-', '')}`);

const lookIn = (name: string) => `set local search_path to "${checked(name)}"`;

type Query = Parameters<Pool['query']>[0];

/**
 * A pool whose connections look in one schema. Drizzle asks the pool itself
 * for single queries, and for a connection when it needs a transaction. (It
 * knows a pool by "Pool" being in its class's name.)
 */
export class BudgetPool {
  constructor(
    private readonly pool: Pool,
    private readonly name: string,
  ) {}

  async connect() {
    const client = await this.pool.connect();
    return {
      query: (query: Query, values?: unknown[]) => {
        const { text } = query as unknown as { text: string };
        // Sent together, so nothing can run in between.
        return /^begin\b/i.test(text) ? client.query(`${text}; ${lookIn(this.name)}`) : client.query(query as never, values as never);
      },
      release: () => {
        client.release();
      },
    };
  }

  async query(query: Query, values?: unknown[]) {
    const client: PoolClient = await this.pool.connect();
    let broken: Error | undefined;
    try {
      await client.query(`begin; ${lookIn(this.name)}`);
      const result = await client.query(query as never, values as never);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback').catch((failed: unknown) => {
        broken = failed as Error;
      });
      throw error;
    } finally {
      // One that couldn't roll back is closed, rather than used again.
      client.release(broken);
    }
  }
}

/** The same for embedded Postgres, which has one connection and shares it out a transaction at a time. */
export function budgetPGlite(client: PGlite, name: string) {
  const transaction = <T>(work: (tx: PGliteTransaction) => Promise<T>) =>
    client.transaction(async (tx) => {
      await tx.exec(lookIn(name));
      return work(tx);
    });
  return {
    transaction,
    query: (...query: Parameters<PGlite['query']>) => transaction((tx) => tx.query(...query)),
  };
}

/**
 * Creates a budget's schema if it's new, and applies the migrations it hasn't
 * had. Drizzle's migrator can't, as the foreign keys in its files name
 * `public`. If several copies of the app start together, one does it while the rest wait.
 */
export async function migrateBudget(db: Database, name: string, migrationsFolder: string): Promise<void> {
  const schema = sql.identifier(checked(name));
  const table = sql`${schema}."__migrations"`;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${name}))`);
    await tx.execute(sql`create schema if not exists ${schema}`);
    await tx.execute(sql`create table if not exists ${table} (created_at bigint primary key)`);
    const applied: unknown = await tx.execute(sql`select max(created_at) as last from ${table}`);
    const [{ last: lastApplied }] = (applied as { rows: [{ last: string | null }] }).rows;
    const last = Number(lastApplied ?? 0);
    for (const migration of readMigrationFiles({ migrationsFolder })) {
      if (migration.folderMillis <= last) continue;
      for (const statement of migration.sql) await tx.execute(sql.raw(statement.replaceAll('"public".', '')));
      await tx.execute(sql`insert into ${table} values (${migration.folderMillis})`);
    }
  });
}

/** Deletes a budget for good. */
export async function dropBudget(db: Database, name: string): Promise<void> {
  await db.execute(sql`drop schema if exists ${sql.identifier(checked(name))} cascade`);
}
