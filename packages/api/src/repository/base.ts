import { asc, eq } from 'drizzle-orm';
import type { Database } from '../db/client.ts';
import * as schema from '../db/schema.ts';
import { NotFoundError } from '../errors.ts';
import { TABLE_NAMES } from './shared.ts';

/** The database, and what every store needs. */
export class StoreBase {
  constructor(protected readonly db: Database) {}

  /**
   * Makes several changes as one: nothing else sees any of them until they're
   * all in, and if one fails, none of them stay. They must all go through the
   * store `work` is given, which is this one inside a database transaction.
   */
  protected atOnce<T>(work: (store: this) => Promise<T>): Promise<T> {
    const Store = this.constructor as new (db: Database) => this;
    return this.db.transaction((tx) => work(new Store(tx)));
  }

  protected async reorder(
    table: typeof schema.rules | typeof schema.recurringTransactions | typeof schema.categoryGroups | typeof schema.categories,
    ids: readonly string[],
  ) {
    const rows = await this.db.select({ id: table.id }).from(table).orderBy(asc(table.sortOrder), asc(table.id));
    const known = new Set(rows.map((row) => row.id));
    const unknown = ids.find((candidate) => !known.has(candidate));
    if (unknown) throw new NotFoundError(TABLE_NAMES.get(table) as string, unknown);
    const order = [...new Set(ids)];
    for (const row of rows) if (!order.includes(row.id)) order.push(row.id);
    for (const [index, rowId] of order.entries()) {
      await this.db
        .update(table)
        .set({ sortOrder: index + 1 })
        .where(eq(table.id, rowId));
    }
  }
}
