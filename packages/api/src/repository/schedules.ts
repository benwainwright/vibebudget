import {
  addDays,
  fitSplits,
  isPaid,
  OVERDUE_DAYS,
  originalPayee,
  pairDistance,
  payments,
  SPLIT_CATEGORY_ID,
  toleranceDays,
  TRANSFER_CATEGORY_ID,
  type IsoDate,
  type PaymentChange,
  type PaymentChangeInput,
  type RecurringInput,
  type RecurringTransaction,
  type Transaction,
  type UpdateRecurringInput,
} from '@budget/core';
import { and, asc, desc, eq, gt, gte, isNotNull, isNull, lt, lte, notInArray, or, sql } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { RECURRING_COLUMNS, id, ON_BOOKS, STARTING_BALANCE_ID, toTransaction } from './shared.ts';
import { ImportStore, wholePart } from './imports.ts';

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
export class ScheduleStore extends ImportStore {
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
    await this.reorder(schema.recurringTransactions, ids);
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
  private async scheduleAndSettled(recurringId: string): Promise<{ schedule: RecurringTransaction; settled: IsoDate[] }> {
    const [schedules, matches] = await Promise.all([this.listRecurring(), this.recurringMatches()]);
    const schedule = schedules.find((candidate) => candidate.id === recurringId);
    if (!schedule) throw new NotFoundError('Recurring transaction', recurringId);
    return { schedule, settled: matches.filter((match) => match.recurringId === recurringId).map((match) => match.date) };
  }

  /** A schedule's payment expected on `date`, before `today`, that nothing has settled. */
  private async overduePayment(
    recurringId: string,
    date: IsoDate,
    today: IsoDate,
  ): Promise<{ schedule: RecurringTransaction; payment: PaymentChange }> {
    const { schedule, settled } = await this.scheduleAndSettled(recurringId);
    const [payment] = payments(schedule, date, date);
    if (date >= today || !payment) throw new BadRequestError(`${schedule.name} has no overdue payment on that date`);
    if (isPaid(schedule, date, settled)) throw new BadRequestError('That payment has already been matched or dismissed');
    return { schedule, payment };
  }

  /** The schedule of a payment that can be changed, as nothing has settled it yet, by the date the schedule gives it. */
  private async changeable(recurringId: string, due: IsoDate): Promise<{ schedule: RecurringTransaction; settled: IsoDate[] }> {
    const found = await this.scheduleAndSettled(recurringId);
    const { schedule, settled } = found;
    const [usual] = payments({ ...schedule, changes: [] }, due, due);
    if (!usual) throw new BadRequestError(`${schedule.name} has no payment on that date`);
    const { date } = schedule.changes?.find((change) => change.due === due) ?? usual;
    if (isPaid(schedule, date, settled)) throw new BadRequestError('That payment has already been matched or dismissed');
    return found;
  }

  /**
   * Changes one payment, by the date the schedule gives it: when it's
   * expected, for how much, and how it's split. The rest of the schedule
   * stays as it is.
   */
  async changePayment(recurringId: string, due: IsoDate, change: PaymentChangeInput): Promise<void> {
    const { schedule, settled } = await this.changeable(recurringId, due);
    for (const { categoryId } of change.splits) await this.requireCategory(categoryId, true);
    // Any closer, and one transaction would count as both payments.
    const tolerance = toleranceDays(schedule.frequency);
    const clash = payments(schedule, addDays(change.date, -tolerance), addDays(change.date, tolerance)).find(
      (payment) => payment.due !== due,
    );
    if (clash) throw new BadRequestError(`That’s too close to the payment on ${clash.date} to tell them apart`);
    if (isPaid(schedule, change.date, settled)) throw new BadRequestError('A payment has already arrived around that date');
    await this.db
      .insert(schema.paymentChanges)
      .values({ recurringId, due, ...change })
      .onConflictDoUpdate({ target: [schema.paymentChanges.recurringId, schema.paymentChanges.due], set: change });
  }

  /** Puts a payment you changed back to what the schedule says. */
  async unchangePayment(recurringId: string, due: IsoDate): Promise<void> {
    await this.changeable(recurringId, due);
    await this.db
      .delete(schema.paymentChanges)
      .where(and(eq(schema.paymentChanges.recurringId, recurringId), eq(schema.paymentChanges.due, due)));
  }

  /** The transactions that could be an overdue payment its schedule didn't recognise, likeliest first. */
  async overdueOptions(recurringId: string, due: IsoDate, today: IsoDate): Promise<Transaction[]> {
    const { schedule, payment } = await this.overduePayment(recurringId, due, today);
    return this.couldPay(schedule, payment, today);
  }

  /**
   * The transactions that could be the payment, likeliest first:
   * from a month before it until today, going the same way, and not already
   * paying something scheduled.
   */
  private async couldPay(schedule: RecurringTransaction, payment: PaymentChange, today: IsoDate): Promise<Transaction[]> {
    const { amount, date: due } = payment;
    const rows = await this.db
      .select({ transaction: schema.transactions })
      .from(schema.transactions)
      .leftJoin(schema.settledPayments, eq(schema.settledPayments.transactionId, schema.transactions.id))
      .where(
        and(
          ON_BOOKS,
          isNull(schema.settledPayments.transactionId),
          or(isNull(schema.transactions.recurringId), eq(schema.transactions.recurringId, schedule.id)),
          sql`${schema.transactions.importId} is distinct from ${STARTING_BALANCE_ID}`,
          amount === null ? undefined : amount < 0 ? lt(schema.transactions.amount, 0) : gt(schema.transactions.amount, 0),
          gte(schema.transactions.date, addDays(due, -OVERDUE_DAYS)),
          lte(schema.transactions.date, today),
        ),
      );
    const tolerance = toleranceDays(schedule.frequency);
    const distance = (transaction: Transaction) =>
      pairDistance(
        { date: due, amount: amount ?? transaction.amount, payee: schedule.name },
        { ...transaction, payee: originalPayee(transaction) },
      );
    return (
      rows
        .map((row) => toTransaction(row.transaction))
        // One the schedule did recognise counts only if it came too late, or early, to pay any of its dates.
        .filter(
          ({ recurringId: linked, date }) =>
            linked === null || payments(schedule, addDays(date, -tolerance), addDays(date, tolerance)).length === 0,
        )
        .sort((a, b) => distance(a) - distance(b))
    );
  }

  /**
   * Settles an overdue payment yourself: with the transaction that paid it,
   * which joins the schedule and takes its category, or the split you planned, unless you chose another,
   * or with null to dismiss it, as it isn't coming.
   */
  async settlePayment(recurringId: string, due: IsoDate, today: IsoDate, transactionId: string | null): Promise<void> {
    const { schedule, payment } = await this.overduePayment(recurringId, due, today);
    if (transactionId === null) {
      await this.db.insert(schema.settledPayments).values({ recurringId, date: due });
      return;
    }
    const transaction = (await this.couldPay(schedule, payment, today)).find((option) => option.id === transactionId);
    if (!transaction) throw new BadRequestError('That transaction can’t be matched to this payment');
    await this.db.insert(schema.settledPayments).values({ recurringId, date: due, transactionId });
    await this.db.update(schema.transactions).set({ recurringId }).where(eq(schema.transactions.id, transactionId));
    const keeps =
      transaction.categoryByHand || transaction.categoryId === SPLIT_CATEGORY_ID || transaction.categoryId === TRANSFER_CATEGORY_ID;
    // Kept as if you chose it, as the rules and schedules that run later don't know this transaction is the payment.
    if (keeps) return;
    const splits = fitSplits(payment.splits, transaction.amount);
    if (splits) await this.splitTransaction(transactionId, splits.map(wholePart));
    else if (schedule.categoryId !== null) await this.updateTransaction(transactionId, { categoryId: schedule.categoryId });
  }

  /** Forgets that you matched or dismissed a payment. Returns the transaction it was matched to, or null. */
  async unsettlePayment(recurringId: string, due: IsoDate): Promise<string | null> {
    const [removed] = await this.db
      .delete(schema.settledPayments)
      .where(and(eq(schema.settledPayments.recurringId, recurringId), eq(schema.settledPayments.date, due)))
      .returning();
    if (!removed) throw new NotFoundError('Settled payment', due);
    return removed.transactionId;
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
