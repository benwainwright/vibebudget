import { required, hasText } from '@budget/core';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '#src/db/client.ts';
import * as schema from '#src/db/schema.ts';
import { NotFoundError } from '#src/errors.ts';

type OrderedTable =
  | typeof schema.rules
  | typeof schema.recurringTransactions
  | typeof schema.categoryGroups
  | typeof schema.categories;

const TABLE_NAMES = new Map<OrderedTable, string>([
  [schema.rules, 'Rule'],
  [schema.recurringTransactions, 'Scheduled payment'],
  [schema.categoryGroups, 'Category group'],
  [schema.categories, 'Category'],
]);

interface ReorderInput {
  database: Database;
  table: OrderedTable;
  ids: readonly string[];
}

export async function reorder({ database, table, ids }: ReorderInput): Promise<void> {
  const rows = await database
    .select({ id: table.id })
    .from(table)
    .orderBy(asc(table.sortOrder), asc(table.id));
  const known = rows.map((row) => row.id);
  const unknown = ids.find((candidate) => !known.includes(candidate));
  if (hasText(unknown)) {
    throw new NotFoundError(required(TABLE_NAMES.get(table)), unknown);
  }
  for (const [index, rowId] of [...new Set([...ids, ...known])].entries()) {
    await database
      .update(table)
      .set({ sortOrder: index + 1 })
      .where(eq(table.id, rowId));
  }
}
