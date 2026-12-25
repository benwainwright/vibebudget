import { asc, eq } from 'drizzle-orm';
import type { Database } from '../db/client.ts';
import * as schema from '../db/schema.ts';
import { NotFoundError } from '../errors.ts';

type OrderedTable = typeof schema.rules | typeof schema.recurringTransactions | typeof schema.categoryGroups | typeof schema.categories;

const TABLE_NAMES = new Map<OrderedTable, string>([
  [schema.rules, 'Rule'],
  [schema.recurringTransactions, 'Scheduled transaction'],
  [schema.categoryGroups, 'Category group'],
  [schema.categories, 'Category'],
]);

/** Puts a table's rows in the order given. Rows left out keep their place after the listed ones. */
export async function reorder(db: Database, table: OrderedTable, ids: readonly string[]): Promise<void> {
  const rows = await db.select({ id: table.id }).from(table).orderBy(asc(table.sortOrder), asc(table.id));
  const known = rows.map((row) => row.id);
  const unknown = ids.find((candidate) => !known.includes(candidate));
  if (unknown) throw new NotFoundError(TABLE_NAMES.get(table) as string, unknown);
  for (const [index, rowId] of [...new Set([...ids, ...known])].entries()) {
    await db
      .update(table)
      .set({ sortOrder: index + 1 })
      .where(eq(table.id, rowId));
  }
}
