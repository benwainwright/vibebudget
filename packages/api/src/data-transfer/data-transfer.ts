import { addDays, boundedQuery, toleranceDays, type Frequency, valueFor } from '@budget/core';
import { sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Database } from '../db/client.ts';
import * as schema from '../db/schema.ts';
import { convertConditions } from '../db/convert-conditions.ts';
import { BadRequestError } from '../errors.ts';

export const EXPORT_FORMAT = 'budget-export';
export const EXPORT_VERSION = 1;
const BATCH = 500;
const POT_SETTINGS_KEY = 'pots';

const TABLES = {
  accounts: schema.accounts,
  categoryGroups: schema.categoryGroups,
  categories: schema.categories,
  assignments: schema.assignments,
  categoryTargets: schema.categoryTargets,
  targetSnoozes: schema.targetSnoozes,
  rules: schema.rules,
  recurringTransactions: schema.recurringTransactions,
  paymentChanges: schema.paymentChanges,
  transactions: schema.transactions,
  settledPayments: schema.settledPayments,
  transactionSplits: schema.transactionSplits,
  deletedImports: schema.deletedImports,
  settings: schema.settings,
  payeeTags: schema.payeeTags,
  potTransfers: schema.potTransfers,
  budgetMoves: schema.budgetMoves,
  scenarios: schema.scenarios,
} as const;

type TableName = keyof typeof TABLES;
type Rows = { [K in TableName]: Record<string, unknown>[] };

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  tables: Rows;
}

export type ImportSummary = { [K in TableName]: number };

const row = z.record(z.string(), z.unknown());
const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT, { error: 'This isn’t a Budget export file' }),
  version: z.number().int().max(EXPORT_VERSION, 'This file is from a newer version of the app. Update this copy first.'),
  exportedAt: z.string(),
  tables: z.object(
    Object.fromEntries(Object.keys(TABLES).map((name) => [name, z.array(row).default([])])) as Record<
      TableName,
      z.ZodDefault<z.ZodArray<typeof row>>
    >,
  ),
});

export function parseExport(text: string): ExportFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BadRequestError('This file isn’t valid JSON. Choose the file the export made.');
  }
  const parsed = exportFileSchema.safeParse(json);
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message as string);
  return parsed.data;
}

export async function exportData(database: Database, now: Date): Promise<ExportFile> {
  const entries = await Promise.all(
    (Object.entries(TABLES) as [TableName, PgTable][]).map(async ([name, table]) => [name, await database.select().from(table)] as const),
  );
  const tables = Object.fromEntries(entries) as Rows;
  tables.accounts = tables.accounts.map((account) => ({ ...account, bankLinkId: null }));
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), tables };
}

export async function importData(database: Database, file: ExportFile): Promise<ImportSummary> {
  const { tables } = file;
  await database
    .transaction(async (tx) => {
      for (const table of Object.values(TABLES).toReversed()) await tx.delete(table);
      await tx.delete(schema.bankLinks);
      await tx.delete(schema.autoBudgetRuns);

      const insert = async (table: PgTable, rows: Record<string, unknown>[]) => {
        for (let start = 0; start < rows.length; start += BATCH) {
          await tx.insert(table).values(rows.slice(start, start + BATCH));
        }
      };
      for (const [name, table] of Object.entries(TABLES) as [TableName, PgTable][]) {
        const rows = valueFor(tables, name);
        switch (name) {
          case 'accounts': {
            await insert(
              table,
              rows.map((account) => ({ ...account, bankLinkId: null })),
            );
            break;
          }
          case 'transactions': {
            await insert(
              table,
              rows.map((transaction) => ({ ...transaction, transferId: null })),
            );
            break;
          }
          case 'settings': {
            await insert(
              table,
              rows.map((setting) =>
                setting['key'] === POT_SETTINGS_KEY ? { ...setting, value: { ...(setting['value'] as object), enabled: false } } : setting,
              ),
            );

            break;
          }
          case 'recurringTransactions': {
            await insert(
              table,
              rows.map(({ matchFrom, endDate, ...schedule }) => ({
                ...schedule,
                query: boundedQuery({
                  query: (schedule['query'] as string | undefined) ?? '',
                  from: (matchFrom as string | null) ?? null,
                  to: endDate ? addDays(endDate as string, toleranceDays(schedule['frequency'] as Frequency)) : null,
                }),
              })),
            );
            break;
          }
          default: {
            await insert(table, rows);
          }
        }
      }
      for (const transaction of tables.transactions.filter((candidate) => typeof candidate['transferId'] === 'string')) {
        await tx.execute(
          sql`update ${schema.transactions} set transfer_id = ${transaction['transferId'] as string} where id = ${transaction['id'] as string}`,
        );
      }
      await convertConditions(tx);
    })
    .catch((error: unknown) => {
      throw new BadRequestError(
        `The file couldn’t be imported, so nothing was changed: ${String((error as Error).message.split('\n', 1)[0])}`,
      );
    });
  return Object.fromEntries(Object.keys(TABLES).map((name) => [name, tables[name as TableName].length])) as ImportSummary;
}
