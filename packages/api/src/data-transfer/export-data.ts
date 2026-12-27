import { keysOf, recordOf, required, valueFor } from '@budget/core';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { Database } from '#src/db/client.ts';
import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  TABLES,
  type ExportFile,
  type Row,
  type TableName,
} from './tables.ts';

export async function exportData(database: Database, now: Date): Promise<ExportFile> {
  const sources: Record<TableName, PgTable> = TABLES;
  const names = keysOf(TABLES);
  const rows = new Map<TableName, Row[]>(
    await Promise.all(
      names.map(
        async (name) => [name, await database.select().from(valueFor(sources, name))] as const,
      ),
    ),
  );
  const accounts = required(rows.get('accounts')).map((account) => ({
    ...account,
    bankLinkId: null,
  }));
  const tables = { ...recordOf(names, (name) => required(rows.get(name))), accounts };
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), tables };
}
