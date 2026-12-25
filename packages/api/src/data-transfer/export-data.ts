import type { PgTable } from 'drizzle-orm/pg-core';
import type { Database } from '#src/db/client.ts';
import { EXPORT_FORMAT, EXPORT_VERSION, TABLES, type ExportFile, type Rows, type TableName } from './tables.ts';

export async function exportData(database: Database, now: Date): Promise<ExportFile> {
  const entries = await Promise.all(
    (Object.entries(TABLES) as [TableName, PgTable][]).map(async ([name, table]) => [name, await database.select().from(table)] as const),
  );
  const tables = Object.fromEntries(entries) as Rows;
  tables.accounts = tables.accounts.map((account) => ({ ...account, bankLinkId: null }));
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), tables };
}
