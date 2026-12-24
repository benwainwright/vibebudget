import { addDays, boundedQuery, toleranceDays, type Frequency } from '@budget/core';
import { sql, type InferInsertModel } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Database } from './db/client.ts';
import * as schema from './db/schema.ts';
import { convertConditions } from './db/convert-conditions.ts';
import { BadRequestError } from './errors.ts';

/** Says a file is one of this app's exports. */
export const EXPORT_FORMAT = 'budget-export';
/** Goes up if a later version can't read older files as they are. */
export const EXPORT_VERSION = 1;
/** Rows per insert: a long history in one statement overflows Drizzle's query builder. */
const BATCH = 500;
const POT_SETTINGS_KEY = 'pots';

/**
 * Everything the app keeps, in the order it can be put back so that what a
 * row points at is already there. Bank links and their tokens are left out:
 * they belong to one copy of the app, and banks are linked again by hand.
 */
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
  format: z.literal(EXPORT_FORMAT, { message: 'This isn’t a Budget export file' }),
  version: z.number().int().max(EXPORT_VERSION, 'This file is from a newer version of the app. Update this copy first.'),
  exportedAt: z.string(),
  tables: z.object(
    Object.fromEntries(Object.keys(TABLES).map((name) => [name, z.array(row).default([])])) as Record<
      TableName,
      z.ZodDefault<z.ZodArray<typeof row>>
    >,
  ),
});

/** Reads an export file, or says what's wrong with it. */
export function parseExport(text: string): ExportFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BadRequestError('This file isn’t valid JSON. Choose the file the export made.');
  }
  const parsed = exportFileSchema.safeParse(json);
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message as string);
  return parsed.data as ExportFile;
}

/** Everything in the app, ready to save to a file. */
export async function exportData(db: Database, now: Date): Promise<ExportFile> {
  const entries = await Promise.all(
    (Object.entries(TABLES) as [TableName, PgTable][]).map(async ([name, table]) => [name, await db.select().from(table)] as const),
  );
  const tables = Object.fromEntries(entries) as Rows;
  // Bank links aren't exported, so nothing can point at one.
  tables.accounts = tables.accounts.map((account) => ({ ...account, bankLinkId: null }));
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), tables };
}

/**
 * Replaces everything in the app with an export, all or nothing. Accounts
 * keep their bank's account id and last sync, so linking the same bank again
 * picks up where the export left off instead of importing everything twice.
 * Moving money between pots is switched off, so two copies of the app don't
 * both move it; it can be switched on again once the bank is linked.
 */
export async function importData(db: Database, file: ExportFile): Promise<ImportSummary> {
  const { tables } = file;
  await db
    .transaction(async (tx) => {
      for (const table of [...Object.values(TABLES)].reverse()) await tx.delete(table);
      await tx.delete(schema.bankLinks);
      // What auto budget did was to the budget that's gone.
      await tx.delete(schema.autoBudgetRuns);

      const insert = async (table: PgTable, rows: Record<string, unknown>[]) => {
        for (let start = 0; start < rows.length; start += BATCH) {
          await tx.insert(table).values(rows.slice(start, start + BATCH) as InferInsertModel<typeof table>[]);
        }
      };
      for (const [name, table] of Object.entries(TABLES) as [TableName, PgTable][]) {
        const rows = tables[name];
        if (name === 'accounts')
          await insert(
            table,
            rows.map((account) => ({ ...account, bankLinkId: null })),
          );
        // A transfer points at its other side, which may come later in the file: links go in afterwards.
        else if (name === 'transactions')
          await insert(
            table,
            rows.map((transaction) => ({ ...transaction, transferId: null })),
          );
        else if (name === 'settings') {
          await insert(
            table,
            rows.map((setting) =>
              setting.key === POT_SETTINGS_KEY ? { ...setting, value: { ...(setting.value as object), enabled: false } } : setting,
            ),
          );
        } else if (name === 'recurringTransactions')
          await insert(
            table,
            // An export from before schedules kept their dates in their queries.
            rows.map(({ matchFrom, endDate, ...schedule }) => ({
              ...schedule,
              query: boundedQuery(
                (schedule.query as string | undefined) ?? '',
                (matchFrom as string | null) ?? null,
                // The last payment could land a little late and still match.
                endDate ? addDays(endDate as string, toleranceDays(schedule.frequency as Frequency)) : null,
              ),
            })),
          );
        else await insert(table, rows);
      }
      for (const transaction of tables.transactions.filter((candidate) => typeof candidate.transferId === 'string')) {
        await tx.execute(
          sql`update ${schema.transactions} set transfer_id = ${transaction.transferId as string} where id = ${transaction.id as string}`,
        );
      }
      // An export from before the query language has conditions for its rules and schedules.
      await convertConditions(tx as unknown as Database);
    })
    .catch((error: unknown) => {
      throw new BadRequestError(`The file couldn’t be imported, so nothing was changed: ${(error as Error).message.split('\n')[0]}`);
    });
  return Object.fromEntries(Object.keys(TABLES).map((name) => [name, tables[name as TableName].length])) as ImportSummary;
}
