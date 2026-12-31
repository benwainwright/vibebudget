import { requirePresent, getMessage } from '@budget/core';
import { sql } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { PGlite, Transaction as PGliteTransaction } from '@electric-sql/pglite';
import type { Pool, PoolClient, QueryConfig } from 'pg';
import { attempt } from '#src/attempt.ts';
import type { Database } from './client.ts';

const NAME = /^budget_[0-9a-f]{32}$/;

function requireSafeName(name: string): string {
  if (!NAME.test(name)) {
    throw new Error(`“${name}” isn’t the name of a budget’s schema`);
  }
  return name;
}

export const getBudgetSchemaName = (userId: string) => requireSafeName(`budget_${userId.replaceAll('-', '')}`);

const lookIn = (name: string) => `set local search_path to "${requireSafeName(name)}"`;

class BudgetPool {
  public constructor(
    private readonly pool: Pool,
    private readonly name: string,
  ) {}

  public async connect() {
    const client = await this.pool.connect();
    return {
      query: (query: QueryConfig, values?: unknown[]) =>
        /^begin\b/i.test(query.text) ? client.query(`${query.text}; ${lookIn(this.name)}`) : client.query(query, values),
      release: () => {
        client.release();
      },
    };
  }

  public async runQuery(query: QueryConfig, values?: unknown[]) {
    const client: PoolClient = await this.pool.connect();
    let broken: Error | null = null;
    try {
      await client.query(`begin; ${lookIn(this.name)}`);
      const result = await client.query(query, values);
      await client.query('commit');
      return result;
    } catch (error) {
      broken = await attempt(
        async () => {
          await client.query('rollback');
          return null;
        },
        (problem) => new Error(getMessage(problem), { cause: problem }),
      );
      throw error;
    } finally {
      client.release(broken ?? undefined);
    }
  }
}

const withMethods = <Client extends object>(client: Client, methods: object): Client =>
  new Proxy(client, { get: (original, key): unknown => Reflect.get(Object.hasOwn(methods, key) ? methods : original, key) });

export function wrapPoolIn(pool: Pool, name: string): Pool {
  const budget = new BudgetPool(pool, name);
  return withMethods(pool, {
    connect: () => budget.connect(),
    query: (query: QueryConfig, values?: unknown[]) => budget.runQuery(query, values),
  });
}

export function wrapPgliteIn(client: PGlite, name: string): PGlite {
  const runTransaction = <Value>(work: (tx: PGliteTransaction) => Promise<Value>) =>
    client.transaction(async (tx) => {
      await tx.exec(lookIn(name));
      return work(tx);
    });
  return withMethods(client, {
    transaction: runTransaction,
    query: (...query: Parameters<PGlite['query']>) => runTransaction((tx) => tx.query(...query)),
  });
}

interface MigrateBudgetInput {
  database: Database;
  name: string;
  migrationsFolder: string;
}

export async function migrateBudget({ database, name, migrationsFolder }: MigrateBudgetInput): Promise<void> {
  const schema = sql.identifier(requireSafeName(name));
  const table = sql`${schema}."__migrations"`;
  await database.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${name}))`);
    await tx.execute(sql`create schema if not exists ${schema}`);
    await tx.execute(sql`create table if not exists ${table} (created_at bigint primary key)`);
    const applied = await tx.execute<{ last: string | null }>(sql`select max(created_at) as last from ${table}`);
    const last = Number(requirePresent(applied.rows[0]).last ?? 0);
    const migrations = readMigrationFiles({ migrationsFolder });
    for (const migration of migrations) {
      if (migration.folderMillis <= last) {
        continue;
      }
      for (const statement of migration.sql) {
        await tx.execute(sql.raw(statement.replaceAll('"public".', '')));
      }
      await tx.execute(sql`insert into ${table} values (${migration.folderMillis})`);
    }
  });
}

export async function dropBudget(database: Database, name: string): Promise<void> {
  await database.execute(sql`drop schema if exists ${sql.identifier(requireSafeName(name))} cascade`);
}
