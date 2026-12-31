import { requirePresent, hasText } from '@budget/core';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '#src/db/client.ts';
import * as schema from '#src/db/schema.ts';
import { NotFoundError } from '#src/errors.ts';

type OrderedTable = typeof schema.rules | typeof schema.recurringTransactions | typeof schema.categoryGroups | typeof schema.categories;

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

interface PlaceInput {
  readonly database: Database;
  readonly table: OrderedTable;
  readonly id: string;
  readonly before: string;
}

async function listInOrder(database: Database, table: OrderedTable): Promise<string[]> {
  const rows = await database.select({ id: table.id }).from(table).orderBy(asc(table.sortOrder), asc(table.id));
  return rows.map((row) => row.id);
}

export async function putBefore({ database, table, id, before }: PlaceInput): Promise<void> {
  const known = await listInOrder(database, table);
  if (!known.includes(before)) {
    return;
  }
  const others = known.filter((other) => other !== id);
  await reorder({ database, table, ids: others.toSpliced(others.indexOf(before), 0, id) });
}

export async function reorder({ database, table, ids }: ReorderInput): Promise<void> {
  const known = await listInOrder(database, table);
  const unknown = ids.find((candidate) => !known.includes(candidate));
  if (hasText(unknown)) {
    throw new NotFoundError(requirePresent(TABLE_NAMES.get(table)), unknown);
  }
  for (const [index, rowId] of [...new Set([...ids, ...known])].entries()) {
    await database
      .update(table)
      .set({ sortOrder: index + 1 })
      .where(eq(table.id, rowId));
  }
}
