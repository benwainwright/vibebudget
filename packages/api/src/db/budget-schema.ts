import { sql } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { PGlite, Transaction as PGliteTransaction } from '@electric-sql/pglite';
import type { Pool, PoolClient } from 'pg';
import { attempt } from '#src/attempt.ts';
import type { Database } from './client.ts';

const NAME = /^budget_[0-9a-f]{32}$/;

function checked(name: string): string {
  if (!NAME.test(name)) {
    throw new Error(`“${name}” isn’t the name of a budget’s schema`);
  }
  return name;
}

export const budgetSchemaName = (userId: string) => checked(`budget_${userId.replaceAll('-', '')}`);

const lookIn = (name: string) => `set local search_path to "${checked(name)}"`;

type Query = Parameters<Pool['query']>[0];

export class BudgetPool {
  public constructor(
    private readonly pool: Pool,
    private readonly name: string,
  ) {}

  public async connect() {
    const client = await this.pool.connect();
    return {
      query: (query: Query, values?: unknown[]) => {
        const { text } = query as unknown as { text: string };
        return /^begin\b/i.test(text) ? client.query(`${text}; ${lookIn(this.name)}`) : client.query(query as never, values as never);
      },
      release: () => {
        client.release();
      },
    };
  }

  public async query(query: Query, values?: unknown[]) {
    const client: PoolClient = await this.pool.connect();
    let broken: Error | undefined;
    try {
      await client.query(`begin; ${lookIn(this.name)}`);
      const result = await client.query(query as never, values as never);
      await client.query('commit');
      return result;
    } catch (error) {
      broken = await attempt(
        async () => {
          await client.query('rollback');
          return undefined;
        },
        (problem) => problem as Error,
      );
      throw error;
    } finally {
      client.release(broken);
    }
  }
}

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

interface MigrateBudgetInput {
  database: Database;
  name: string;
  migrationsFolder: string;
}

export async function migrateBudget({ database, name, migrationsFolder }: MigrateBudgetInput): Promise<void> {
  const schema = sql.identifier(checked(name));
  const table = sql`${schema}."__migrations"`;
  await database.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${name}))`);
    await tx.execute(sql`create schema if not exists ${schema}`);
    await tx.execute(sql`create table if not exists ${table} (created_at bigint primary key)`);
    const applied: unknown = await tx.execute(sql`select max(created_at) as last from ${table}`);
    const [{ last: lastApplied }] = (applied as { rows: [{ last: string | null }] }).rows;
    const last = Number(lastApplied ?? 0);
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
  await database.execute(sql`drop schema if exists ${sql.identifier(checked(name))} cascade`);
}
