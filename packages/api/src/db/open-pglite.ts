import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { budgetPGlite, migrateBudget } from './budget-schema.ts';
import type { Database, DatabaseHandle } from './client.ts';
import { convertConditions } from './convert-conditions.ts';
import * as schema from './schema.ts';
import { sharedMigrations } from './shared-migrations.ts';

export async function setUpPGlite(client: PGlite, migrationsFolder: string): Promise<DatabaseHandle> {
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

export const openPGlite = (directory: string | undefined, migrationsFolder: string): Promise<DatabaseHandle> =>
  setUpPGlite(new PGlite(directory), migrationsFolder);
