import { sql } from 'drizzle-orm';
import type { Database, DatabaseHandle } from '#src/db/client.ts';
import { Repository } from '#src/repository/repository.ts';
import { openMigratedDatabase } from './migrated-database.ts';

const shared: { database?: Promise<DatabaseHandle> } = {};

export async function createRepository() {
  shared.database ??= openMigratedDatabase();
  const database = await shared.database;
  await database.db.execute(
    sql`truncate table transactions, assignments, categories, category_targets, category_groups, accounts, bank_links, rules, recurring_transactions, transaction_splits, settings, pot_transfers, access_tokens, auto_budget_runs, budget_moves, scenarios, received_changes cascade`,
  );
  await database.db.execute(sql`truncate table shared.users`);
  return { repository: new Repository(database.db), database };
}

export const databaseOf = (repository: Repository): Database => (repository as unknown as { database: Database }).database;
