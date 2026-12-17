import { type RecurringInput, type RecurringTransaction, type Transaction, type UpdateRecurringInput } from '@budget/core';
import { and, asc, desc, eq, isNotNull, sql } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { NotFoundError } from '../errors.ts';
import { RECURRING_COLUMNS, id, toTransaction, ON_BOOKS } from './shared.ts';
import { ImportStore } from './imports.ts';

/** Scheduled transactions, and the transactions they matched. */
export class ScheduleStore extends ImportStore {
  async listRecurring(): Promise<RecurringTransaction[]> {
    return this.db
      .select(RECURRING_COLUMNS)
      .from(schema.recurringTransactions)
      .orderBy(asc(schema.recurringTransactions.sortOrder), asc(schema.recurringTransactions.id));
  }

  async createRecurring(input: RecurringInput): Promise<RecurringTransaction> {
    await this.requireCategory(input.categoryId, true);
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.recurringTransactions.sortOrder}), 0) + 1` })
      .from(schema.recurringTransactions)) as [{ next: number }];
    const [row] = (await this.db
      .insert(schema.recurringTransactions)
      .values({ id: id(), ...input, sortOrder: Number(next) })
      .returning(RECURRING_COLUMNS)) as [RecurringTransaction];
    return row;
  }

  async updateRecurring(recurringId: string, changes: UpdateRecurringInput): Promise<RecurringTransaction> {
    await this.requireCategory(changes.categoryId, true);
    const [row] = await this.db
      .update(schema.recurringTransactions)
      .set(changes)
      .where(eq(schema.recurringTransactions.id, recurringId))
      .returning(RECURRING_COLUMNS);
    if (!row) throw new NotFoundError('Recurring transaction', recurringId);
    return row;
  }

  async deleteRecurring(recurringId: string): Promise<void> {
    const deleted = await this.db
      .delete(schema.recurringTransactions)
      .where(eq(schema.recurringTransactions.id, recurringId))
      .returning({ id: schema.recurringTransactions.id });
    if (deleted.length === 0) throw new NotFoundError('Recurring transaction', recurringId);
  }

  async reorderRecurring(ids: readonly string[]): Promise<RecurringTransaction[]> {
    await this.reorder(schema.recurringTransactions, ids);
    return this.listRecurring();
  }

  async unlinkRecurring(recurringId: string): Promise<void> {
    await this.db.update(schema.transactions).set({ recurringId: null }).where(eq(schema.transactions.recurringId, recurringId));
  }

  /** Every transaction linked to a recurring transaction, newest first. */
  async recurringMatches(): Promise<Transaction[]> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(isNotNull(schema.transactions.recurringId), ON_BOOKS))
      .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt));
    return rows.map(toTransaction);
  }
}
