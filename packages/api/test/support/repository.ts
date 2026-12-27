import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { openAsBlob } from 'node:fs';
import { inject } from 'vitest';
import type { Database, DatabaseHandle } from '#src/db/client.ts';
import { setUpPGlite } from '#src/db/open-pglite.ts';
import { Repository } from '#src/repository/repository.ts';
import { migrationsFolder } from './migrations-folder.ts';

const shared: { database?: Promise<DatabaseHandle> } = {};

async function openSnapshot(): Promise<DatabaseHandle> {
  const snapshot = await openAsBlob(inject('databaseSnapshot'));
  return setUpPGlite(new PGlite({ loadDataDir: snapshot }), migrationsFolder);
}

export async function createRepository() {
  shared.database ??= openSnapshot();
  const database = await shared.database;
  await database.db.execute(
    sql`truncate table transactions, assignments, categories, category_targets, category_groups, accounts, bank_links, rules, recurring_transactions, transaction_splits, settings, pot_transfers, access_tokens, auto_budget_runs, budget_moves, scenarios, received_changes cascade`,
  );
  await database.db.execute(sql`truncate table shared.users`);
  return { repository: new Repository(database.db), database };
}

export const databaseOf = (repository: Repository): Database =>
  (repository as unknown as { database: Database }).database;
