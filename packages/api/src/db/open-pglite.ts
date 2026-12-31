import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { wrapPgliteIn, migrateBudget } from './budget-schema.ts';
import type { DatabaseHandle } from './client.ts';
import { convertConditions } from './convert-conditions.ts';
import * as schema from './schema.ts';
import { locateSharedMigrations } from './shared-migrations.ts';

export async function setUpPGlite(client: PGlite, migrationsFolder: string): Promise<DatabaseHandle> {
  const database = drizzle(client, { schema });
  await migrate(database, { migrationsFolder });
  await migrate(database, locateSharedMigrations(migrationsFolder));
  await convertConditions(database);
  const openBudget = async (name: string) => {
    const budget = drizzle(wrapPgliteIn(client, name), { schema });
    await migrateBudget({ database: budget, name, migrationsFolder });
    return budget;
  };
  return { db: database, openBudget, close: () => client.close() };
}

export const openPGlite = (directory: string | undefined, migrationsFolder: string): Promise<DatabaseHandle> =>
  setUpPGlite(new PGlite(directory), migrationsFolder);
