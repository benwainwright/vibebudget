import type { RecurringTransaction, RecurringInput, UpdateRecurringInput, IsoDate } from '@budget/core';
import { RECURRING_COLUMNS, id, ON_BOOKS } from './shared.ts';
import * as schema from '../db/schema.ts';
import { asc, sql, eq, isNotNull, and, notInArray, desc, isNull } from 'drizzle-orm';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { reorder } from './reorder.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** A payment of a schedule that is settled: by a transaction, or because you dismissed it. */
export interface RecurringMatch {
  recurringId: string | null;
  /** The transaction's date or, when you settled the payment yourself, the date it was due. */
  date: string;
  /** The transaction that paid it; null when you dismissed the payment. */
  transaction: { date: string; amount: number } | null;
  dismissed: boolean;
  /** True when you matched or dismissed it yourself. */
  byHand: boolean;
}

/** Scheduled transactions, and the transactions they matched. */
export class SchedulesStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  async listRecurring(): Promise<RecurringTransaction[]> {
    const [schedules, changes] = await Promise.all([
      this.db
        .select(RECURRING_COLUMNS)
        .from(schema.recurringTransactions)
        .orderBy(asc(schema.recurringTransactions.sortOrder), asc(schema.recurringTransactions.id)),
      this.db.select().from(schema.paymentChanges).orderBy(asc(schema.paymentChanges.due)),
    ]);
    return schedules.map((schedule) => ({
      ...schedule,
      changes: changes.filter((change) => change.recurringId === schedule.id).map(({ recurringId: _, ...change }) => change),
    }));
  }

  async createRecurring(input: RecurringInput): Promise<RecurringTransaction> {
    await this.repository.categories.requireCategory(input.categoryId, true);
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.recurringTransactions.sortOrder}), 0) + 1` })
      .from(schema.recurringTransactions)) as [{ next: number }];
    const [row] = (await this.db
      .insert(schema.recurringTransactions)
      .values({ id: id(), ...input, sortOrder: next })
      .returning(RECURRING_COLUMNS)) as [RecurringTransaction];
    return row;
  }

  async updateRecurring(recurringId: string, changes: UpdateRecurringInput): Promise<RecurringTransaction> {
    await this.repository.categories.requireCategory(changes.categoryId, true);
    const [current] = await this.db
      .select(RECURRING_COLUMNS)
      .from(schema.recurringTransactions)
      .where(eq(schema.recurringTransactions.id, recurringId));
    // As for a new one, whichever of the two is changing.
    const { anchorDate, nextDate } = { ...current, ...changes };
    if ((changes.anchorDate || changes.nextDate) && anchorDate && nextDate && nextDate <= anchorDate) {
      throw new BadRequestError('The next payment must come after the first');
    }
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
    await reorder(this.db, schema.recurringTransactions, ids);
    return this.listRecurring();
  }

  /** Unlinks a schedule's transactions, but for the ones you matched to it yourself. */
  async unlinkRecurring(recurringId: string): Promise<void> {
    const byHand = this.db
      .select({ id: schema.settledPayments.transactionId })
      .from(schema.settledPayments)
      .where(isNotNull(schema.settledPayments.transactionId));
    await this.db
      .update(schema.transactions)
      .set({ recurringId: null })
      .where(and(eq(schema.transactions.recurringId, recurringId), notInArray(schema.transactions.id, byHand)));
  }

  /** A schedule, and the dates its payments were settled. */
  async scheduleAndSettled(recurringId: string): Promise<{ schedule: RecurringTransaction; settled: IsoDate[] }> {
    const [schedules, matches] = await Promise.all([this.listRecurring(), this.recurringMatches()]);
    const schedule = schedules.find((candidate) => candidate.id === recurringId);
    if (!schedule) throw new NotFoundError('Recurring transaction', recurringId);
    return { schedule, settled: matches.filter((match) => match.recurringId === recurringId).map((match) => match.date) };
  }

  /**
   * Everything that settles a schedule's payments: the transactions it
   * recognised or you matched to it, newest first, then the payments you
   * dismissed. Only these columns, as this is read on every budget and home page
   * load and the whole rows would be most of what the database sends.
   */
  async recurringMatches(): Promise<RecurringMatch[]> {
    const [seen, dismissed] = await Promise.all([
      this.db
        .select({
          recurringId: schema.transactions.recurringId,
          date: schema.transactions.date,
          amount: schema.transactions.amount,
          due: schema.settledPayments.date,
        })
        .from(schema.transactions)
        .leftJoin(schema.settledPayments, eq(schema.settledPayments.transactionId, schema.transactions.id))
        .where(and(isNotNull(schema.transactions.recurringId), ON_BOOKS))
        .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt)),
      this.db.select().from(schema.settledPayments).where(isNull(schema.settledPayments.transactionId)),
    ]);
    return [
      ...seen.map(({ recurringId, date, amount, due }) => ({
        recurringId,
        date: due ?? date,
        transaction: { date, amount },
        dismissed: false,
        byHand: due !== null,
      })),
      ...dismissed.map(({ recurringId, date }) => ({ recurringId, date, transaction: null, dismissed: true, byHand: true })),
    ];
  }
}
