import { addDays, boundedQuery, toleranceDays, valueFor, valueIfKnown, type Frequency, hasText } from '@budget/core';
import { sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { Database } from '#src/db/client.ts';
import { convertConditions } from '#src/db/convert-conditions.ts';
import * as schema from '#src/db/schema.ts';
import { BadRequestError, messageOf } from '#src/errors.ts';
import { TABLES, type ExportFile, type ImportSummary, type Row, type Rows, type TableName } from './tables.ts';

const BATCH = 500;
const POT_SETTINGS_KEY = 'pots';

const withPotSyncOff = (setting: Row): Row =>
  setting['key'] === POT_SETTINGS_KEY ? { ...setting, value: { ...(setting['value'] as object), enabled: false } } : setting;

const withDatesInQuery = ({ matchFrom, endDate, ...schedule }: Row): Row => ({
  ...schedule,
  query: boundedQuery({
    query: (schedule['query'] as string | undefined) ?? '',
    from: (matchFrom as string | null) ?? null,
    to: hasText(endDate as string | null | undefined)
      ? addDays(endDate as string, toleranceDays(schedule['frequency'] as Frequency))
      : null,
  }),
});

const CONVERSIONS: Partial<Record<TableName, (row: Row) => Row>> = {
  accounts: (account) => ({ ...account, bankLinkId: null }),
  transactions: (transaction) => ({ ...transaction, transferId: null }),
  settings: withPotSyncOff,
  recurringTransactions: withDatesInQuery,
};

async function clear(database: Database): Promise<void> {
  for (const table of Object.values(TABLES).toReversed()) {
    await database.delete(table);
  }
  await database.delete(schema.bankLinks);
  await database.delete(schema.autoBudgetRuns);
}

interface InsertInput {
  database: Database;
  table: PgTable;
  rows: Row[];
}

async function insertInBatches({ database, table, rows }: InsertInput): Promise<void> {
  for (let start = 0; start < rows.length; start += BATCH) {
    await database.insert(table).values(rows.slice(start, start + BATCH));
  }
}

async function insertAll(database: Database, tables: Rows): Promise<void> {
  const entries = Object.entries(TABLES) as [TableName, PgTable][];
  for (const [name, table] of entries) {
    const convert = valueIfKnown(CONVERSIONS, name);
    const rows = valueFor(tables, name);
    await insertInBatches({ database, table, rows: convert ? rows.map((row) => convert(row)) : rows });
  }
}

async function joinTransfers(database: Database, transactions: readonly Row[]): Promise<void> {
  const transfers = transactions.filter((candidate) => typeof candidate['transferId'] === 'string');
  for (const { id, transferId } of transfers) {
    await database.execute(sql`update ${schema.transactions} set transfer_id = ${transferId as string} where id = ${id as string}`);
  }
}

export async function importData(database: Database, { tables }: ExportFile): Promise<ImportSummary> {
  try {
    await database.transaction(async (tx) => {
      await clear(tx);
      await insertAll(tx, tables);
      await joinTransfers(tx, tables.transactions);
      await convertConditions(tx);
    });
  } catch (error) {
    throw new BadRequestError(`The file couldn’t be imported, so nothing was changed: ${String(messageOf(error).split('\n', 1)[0])}`);
  }
  const counts = Object.keys(TABLES).map((name) => [name, valueFor(tables, name as TableName).length]);
  return Object.fromEntries(counts) as ImportSummary;
}
