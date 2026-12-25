import type { Minor } from '@budget/core';
import {
  type IsoDate,
  type RecurringTransaction,
  type PaymentChange,
  payments,
  isPaid,
  type PaymentChangeInput,
  toleranceDays,
  addDays,
  type Transaction,
  OVERDUE_DAYS,
  pairDistance,
  originalPayee,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  fitSplits,
} from '@budget/core';
import { BadRequestError, NotFoundError } from '../errors.ts';
import * as schema from '../db/schema.ts';
import { and, eq, isNull, or, sql, lt, gt, gte, lte } from 'drizzle-orm';
import { ON_BOOKS, STARTING_BALANCE_ID, toTransaction } from './shared.ts';
import { wholePart } from './shared.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** Picks out transactions in the direction of an amount, or any for an amount that isn't known. */
function goingTheSameWay(amount: Minor | null) {
  if (amount === null) return undefined;
  return amount < 0 ? lt(schema.transactions.amount, 0) : gt(schema.transactions.amount, 0);
}

/** Whether a category stays when a transaction is matched to a payment. */
const keepsCategory = ({ categoryByHand, categoryId }: Transaction): boolean =>
  categoryByHand || categoryId === SPLIT_CATEGORY_ID || categoryId === TRANSFER_CATEGORY_ID;

/** Single payments of a schedule: settling and changing them. */
export class SchedulePaymentsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /** A schedule's payment expected on `date`, before `today`, that nothing has settled. */
  private async overduePayment(
    recurringId: string,
    date: IsoDate,
    today: IsoDate,
  ): Promise<{ schedule: RecurringTransaction; payment: PaymentChange }> {
    const { schedule, settled } = await this.repository.schedules.scheduleAndSettled(recurringId);
    const [payment] = payments(schedule, date, date);
    if (date >= today || !payment) throw new BadRequestError(`${schedule.name} has no overdue payment on that date`);
    if (isPaid(schedule, date, settled)) throw new BadRequestError('That payment has already been matched or dismissed');
    return { schedule, payment };
  }

  /** The schedule of a payment that can be changed, as nothing has settled it yet, by the date the schedule gives it. */
  private async changeable(recurringId: string, due: IsoDate): Promise<{ schedule: RecurringTransaction; settled: IsoDate[] }> {
    const found = await this.repository.schedules.scheduleAndSettled(recurringId);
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
    for (const { categoryId } of change.splits) await this.repository.categories.requireCategory(categoryId, true);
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
    const candidates = await this.unusedTransactions(schedule, payment, today);
    const tolerance = toleranceDays(schedule.frequency);
    // One the schedule did recognise counts only if it came too late, or early, to pay any of its dates.
    const paysNothing = ({ recurringId, date }: Transaction) =>
      recurringId === null || payments(schedule, addDays(date, -tolerance), addDays(date, tolerance)).length === 0;
    const distance = (transaction: Transaction) =>
      pairDistance(
        { date: payment.date, amount: payment.amount ?? transaction.amount, payee: schedule.name },
        { ...transaction, payee: originalPayee(transaction) },
      );
    return candidates.filter(paysNothing).sort((a, b) => distance(a) - distance(b));
  }

  /** Transactions around a payment that go the same way and pay nothing you've matched by hand, nor another schedule. */
  private async unusedTransactions(schedule: RecurringTransaction, payment: PaymentChange, today: IsoDate): Promise<Transaction[]> {
    const { transactions, settledPayments } = schema;
    const rows = await this.db
      .select({ transaction: transactions })
      .from(transactions)
      .leftJoin(settledPayments, eq(settledPayments.transactionId, transactions.id))
      .where(
        and(
          ON_BOOKS,
          isNull(settledPayments.transactionId),
          or(isNull(transactions.recurringId), eq(transactions.recurringId, schedule.id)),
          sql`${transactions.importId} is distinct from ${STARTING_BALANCE_ID}`,
          goingTheSameWay(payment.amount),
          gte(transactions.date, addDays(payment.date, -OVERDUE_DAYS)),
          lte(transactions.date, today),
        ),
      );
    return rows.map((row) => toTransaction(row.transaction));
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
    // Kept as if you chose it, as the rules and schedules that run later don't know this transaction is the payment.
    if (!keepsCategory(transaction)) await this.categoriseAsPlanned(transaction, schedule, payment);
  }

  private async categoriseAsPlanned({ id, amount }: Transaction, { categoryId }: RecurringTransaction, { splits }: PaymentChange) {
    const parts = fitSplits(splits, amount);
    if (parts) await this.repository.splits.splitTransaction(id, parts.map(wholePart));
    else if (categoryId !== null) await this.repository.transactionEdits.updateTransaction(id, { categoryId });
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
}
