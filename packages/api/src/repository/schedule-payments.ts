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

function goingTheSameWay(amount: Minor | null) {
  if (amount === null) return undefined;
  return amount < 0 ? lt(schema.transactions.amount, 0) : gt(schema.transactions.amount, 0);
}

const keepsCategory = ({ categoryByHand, categoryId }: Transaction): boolean =>
  categoryByHand || categoryId === SPLIT_CATEGORY_ID || categoryId === TRANSFER_CATEGORY_ID;

export class SchedulePaymentsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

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

  private async changeable(recurringId: string, due: IsoDate): Promise<{ schedule: RecurringTransaction; settled: IsoDate[] }> {
    const found = await this.repository.schedules.scheduleAndSettled(recurringId);
    const { schedule, settled } = found;
    const [usual] = payments({ ...schedule, changes: [] }, due, due);
    if (!usual) throw new BadRequestError(`${schedule.name} has no payment on that date`);
    const { date } = schedule.changes?.find((change) => change.due === due) ?? usual;
    if (isPaid(schedule, date, settled)) throw new BadRequestError('That payment has already been matched or dismissed');
    return found;
  }

  async changePayment(recurringId: string, due: IsoDate, change: PaymentChangeInput): Promise<void> {
    const { schedule, settled } = await this.changeable(recurringId, due);
    for (const { categoryId } of change.splits) await this.repository.categories.requireCategory(categoryId, true);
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

  async unchangePayment(recurringId: string, due: IsoDate): Promise<void> {
    await this.changeable(recurringId, due);
    await this.db
      .delete(schema.paymentChanges)
      .where(and(eq(schema.paymentChanges.recurringId, recurringId), eq(schema.paymentChanges.due, due)));
  }

  async overdueOptions(recurringId: string, due: IsoDate, today: IsoDate): Promise<Transaction[]> {
    const { schedule, payment } = await this.overduePayment(recurringId, due, today);
    return this.couldPay(schedule, payment, today);
  }

  private async couldPay(schedule: RecurringTransaction, payment: PaymentChange, today: IsoDate): Promise<Transaction[]> {
    const candidates = await this.unusedTransactions(schedule, payment, today);
    const tolerance = toleranceDays(schedule.frequency);
    const paysNothing = ({ recurringId, date }: Transaction) =>
      recurringId === null || payments(schedule, addDays(date, -tolerance), addDays(date, tolerance)).length === 0;
    const distance = (transaction: Transaction) =>
      pairDistance(
        { date: payment.date, amount: payment.amount ?? transaction.amount, payee: schedule.name },
        { ...transaction, payee: originalPayee(transaction) },
      );
    return candidates.filter(paysNothing).sort((a, b) => distance(a) - distance(b));
  }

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
    if (!keepsCategory(transaction)) await this.categoriseAsPlanned(transaction, schedule, payment);
  }

  private async categoriseAsPlanned({ id, amount }: Transaction, { categoryId }: RecurringTransaction, { splits }: PaymentChange) {
    const parts = fitSplits(splits, amount);
    if (parts) await this.repository.splits.splitTransaction(id, parts.map(wholePart));
    else if (categoryId !== null) await this.repository.transactionEdits.updateTransaction(id, { categoryId });
  }

  async unsettlePayment(recurringId: string, due: IsoDate): Promise<string | null> {
    const [removed] = await this.db
      .delete(schema.settledPayments)
      .where(and(eq(schema.settledPayments.recurringId, recurringId), eq(schema.settledPayments.date, due)))
      .returning();
    if (!removed) throw new NotFoundError('Settled payment', due);
    return removed.transactionId;
  }
}
