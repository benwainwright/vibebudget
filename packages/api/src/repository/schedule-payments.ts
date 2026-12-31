import {
  type Minor,
  type IsoDate,
  type RecurringTransaction,
  type PaymentChange,
  listPayments,
  isPaid,
  type PaymentChangeInput,
  computeToleranceDays,
  addDays,
  type Transaction,
  OVERDUE_DAYS,
  pairDistance,
  getOriginalPayee,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  fitSplits,
} from '@budget/core';
import { formatDayAndMonth } from '#src/day-and-month.ts';
import { BadRequestError, NotFoundError } from '#src/errors.ts';
import * as schema from '#src/db/schema.ts';
import { and, eq, isNull, or, sql, lt, gt, gte, lte } from 'drizzle-orm';
import { ON_BOOKS, STARTING_BALANCE_ID, toTransaction, toWholePart } from './shared.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

function selectSameDirection(amount: Minor | null) {
  if (amount === null) {
    return;
  }
  return amount < 0 ? lt(schema.transactions.amount, 0) : gt(schema.transactions.amount, 0);
}

const isCategoryKept = ({ categoryByHand, categoryId }: Transaction): boolean =>
  categoryByHand || categoryId === SPLIT_CATEGORY_ID || categoryId === TRANSFER_CATEGORY_ID;

interface OverduePaymentInput {
  recurringId: string;
  date: IsoDate;
  today: IsoDate;
}

interface CouldPayInput {
  schedule: RecurringTransaction;
  payment: PaymentChange;
  today: IsoDate;
}

interface UnusedTransactionsInput {
  schedule: RecurringTransaction;
  payment: PaymentChange;
  today: IsoDate;
}

interface SettlePaymentInput {
  recurringId: string;
  due: IsoDate;
  today: IsoDate;
  transactionId: string | null;
}

interface CategoriseAsPlannedInput {
  transaction: Transaction;
  recurringTransaction: RecurringTransaction;
  paymentChange: PaymentChange;
}

export class SchedulePaymentsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async changePayment({
    recurringId,
    due,
    change,
  }: {
    recurringId: string;
    due: IsoDate;
    change: PaymentChangeInput;
  }): Promise<void> {
    const { schedule, settled } = await this.requireChangeable(recurringId, due);
    for (const { categoryId } of change.splits) {
      await this.repository.categories.requireCategory(categoryId, true);
    }
    const tolerance = computeToleranceDays(schedule.frequency);
    const clash = listPayments({ schedule, from: addDays(change.date, -tolerance), to: addDays(change.date, tolerance) }).find(
      (payment) => payment.due !== due,
    );
    if (clash) {
      throw new BadRequestError(`That’s too close to the payment on ${formatDayAndMonth(clash.date)} to tell them apart`);
    }
    if (isPaid({ schedule, due: change.date, paid: settled })) {
      throw new BadRequestError('A payment has already arrived around that date');
    }
    await this.database
      .insert(schema.paymentChanges)
      .values({ recurringId, due, ...change })
      .onConflictDoUpdate({ target: [schema.paymentChanges.recurringId, schema.paymentChanges.due], set: change });
  }

  public async unchangePayment(recurringId: string, due: IsoDate): Promise<void> {
    await this.requireChangeable(recurringId, due);
    await this.database
      .delete(schema.paymentChanges)
      .where(and(eq(schema.paymentChanges.recurringId, recurringId), eq(schema.paymentChanges.due, due)));
  }

  public async listOverdueOptions({
    recurringId,
    due,
    today,
  }: {
    recurringId: string;
    due: IsoDate;
    today: IsoDate;
  }): Promise<Transaction[]> {
    const { schedule, payment } = await this.readOverduePayment({ recurringId, date: due, today });
    return this.listThatCouldPay({ schedule, payment, today });
  }

  public async settlePayment(input: SettlePaymentInput): Promise<void> {
    await this.repository.runAtOnce(({ schedulePayments }) => schedulePayments.recordSettled(input));
  }

  public async unsettlePayment(recurringId: string, due: IsoDate): Promise<string | null> {
    const [removed] = await this.database
      .delete(schema.settledPayments)
      .where(and(eq(schema.settledPayments.recurringId, recurringId), eq(schema.settledPayments.date, due)))
      .returning();
    if (!removed) {
      throw new NotFoundError('Settled payment', due);
    }
    return removed.transactionId;
  }

  private async recordSettled({ recurringId, due, today, transactionId }: SettlePaymentInput): Promise<void> {
    const { schedule, payment } = await this.readOverduePayment({ recurringId, date: due, today });
    if (transactionId === null) {
      await this.database.insert(schema.settledPayments).values({ recurringId, date: due });
      return;
    }
    const options = await this.listThatCouldPay({ schedule, payment, today });
    const transaction = options.find((option) => option.id === transactionId);
    if (!transaction) {
      throw new BadRequestError('That transaction can’t be matched to this payment');
    }
    await this.database.insert(schema.settledPayments).values({ recurringId, date: due, transactionId });
    await this.database.update(schema.transactions).set({ recurringId }).where(eq(schema.transactions.id, transactionId));
    if (!isCategoryKept(transaction)) {
      await this.categoriseAsPlanned({ transaction, recurringTransaction: schedule, paymentChange: payment });
    }
  }

  private async readOverduePayment({
    recurringId,
    date,
    today,
  }: OverduePaymentInput): Promise<{ schedule: RecurringTransaction; payment: PaymentChange }> {
    const { schedule, settled } = await this.repository.schedules.getScheduleAndSettled(recurringId);
    const [payment] = listPayments({ schedule, from: date, to: date });
    if (!payment || date >= today) {
      throw new BadRequestError(`${schedule.name} has no overdue payment on that date`);
    }
    if (isPaid({ schedule, due: date, paid: settled })) {
      throw new BadRequestError('That payment has already been matched or dismissed');
    }
    return { schedule, payment };
  }

  private async requireChangeable(recurringId: string, due: IsoDate): Promise<{ schedule: RecurringTransaction; settled: IsoDate[] }> {
    const found = await this.repository.schedules.getScheduleAndSettled(recurringId);
    const { schedule, settled } = found;
    const [usual] = listPayments({ schedule: { ...schedule, changes: [] }, from: due, to: due });
    if (!usual) {
      throw new BadRequestError(`${schedule.name} has no payment on that date`);
    }
    const { date } = schedule.changes?.find((change) => change.due === due) ?? usual;
    if (isPaid({ schedule, due: date, paid: settled })) {
      throw new BadRequestError('That payment has already been matched or dismissed');
    }
    return found;
  }

  private async listThatCouldPay({ schedule, payment, today }: CouldPayInput): Promise<Transaction[]> {
    const candidates = await this.listUnusedTransactions({ schedule, payment, today });
    const tolerance = computeToleranceDays(schedule.frequency);
    const isPayingNothing = ({ recurringId, date }: Transaction) =>
      recurringId === null || listPayments({ schedule, from: addDays(date, -tolerance), to: addDays(date, tolerance) }).length === 0;
    const measureDistance = (transaction: Transaction) =>
      pairDistance(
        { date: payment.date, amount: payment.amount ?? transaction.amount, payee: schedule.name },
        { ...transaction, payee: getOriginalPayee(transaction) },
      );
    return candidates
      .filter((candidate) => isPayingNothing(candidate))
      .toSorted((first, second) => measureDistance(first) - measureDistance(second));
  }

  private async listUnusedTransactions({ schedule, payment, today }: UnusedTransactionsInput): Promise<Transaction[]> {
    const { transactions, settledPayments } = schema;
    const unlinked = or(isNull(transactions.recurringId), eq(transactions.recurringId, schedule.id));
    const earliest = addDays(payment.date, -OVERDUE_DAYS);
    const rows = await this.database
      .select({ transaction: transactions })
      .from(transactions)
      .leftJoin(settledPayments, eq(settledPayments.transactionId, transactions.id))
      .where(
        and(
          ON_BOOKS,
          isNull(settledPayments.transactionId),
          unlinked,
          sql`${transactions.importId} is distinct from ${STARTING_BALANCE_ID}`,
          selectSameDirection(payment.amount),
          gte(transactions.date, earliest),
          lte(transactions.date, today),
        ),
      );
    return rows.map((row) => toTransaction(row.transaction));
  }

  private async categoriseAsPlanned({
    transaction: { id, amount },
    recurringTransaction: { categoryId },
    paymentChange: { splits },
  }: CategoriseAsPlannedInput) {
    const parts = fitSplits(splits, amount);
    if (parts) {
      await this.repository.splits.splitTransaction(
        id,
        parts.map((part) => toWholePart(part)),
      );
    } else if (categoryId !== null) {
      await this.repository.transactionEdits.updateTransaction(id, { categoryId });
    }
  }
}
