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
import { BadRequestError, NotFoundError } from '#src/errors.ts';
import * as schema from '#src/db/schema.ts';
import { and, eq, isNull, or, sql, lt, gt, gte, lte } from 'drizzle-orm';
import { ON_BOOKS, STARTING_BALANCE_ID, toTransaction } from './shared.ts';
import { wholePart } from './shared.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

function goingTheSameWay(amount: Minor | null) {
  if (amount === null) {
    return undefined;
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
    const { schedule, settled } = await this.changeable(recurringId, due);
    for (const { categoryId } of change.splits) {
      await this.repository.categories.requireCategory(categoryId, true);
    }
    const tolerance = toleranceDays(schedule.frequency);
    const clash = payments({
      schedule,
      from: addDays(change.date, -tolerance),
      to: addDays(change.date, tolerance),
    }).find((payment) => payment.due !== due);
    if (clash) {
      throw new BadRequestError(
        `That’s too close to the payment on ${clash.date} to tell them apart`,
      );
    }
    if (isPaid({ schedule, due: change.date, paid: settled })) {
      throw new BadRequestError('A payment has already arrived around that date');
    }
    await this.database
      .insert(schema.paymentChanges)
      .values({ recurringId, due, ...change })
      .onConflictDoUpdate({
        target: [schema.paymentChanges.recurringId, schema.paymentChanges.due],
        set: change,
      });
  }

  public async unchangePayment(recurringId: string, due: IsoDate): Promise<void> {
    await this.changeable(recurringId, due);
    await this.database
      .delete(schema.paymentChanges)
      .where(
        and(eq(schema.paymentChanges.recurringId, recurringId), eq(schema.paymentChanges.due, due)),
      );
  }

  public async overdueOptions({
    recurringId,
    due,
    today,
  }: {
    recurringId: string;
    due: IsoDate;
    today: IsoDate;
  }): Promise<Transaction[]> {
    const { schedule, payment } = await this.overduePayment({ recurringId, date: due, today });
    return this.couldPay({ schedule, payment, today });
  }

  public async settlePayment({
    recurringId,
    due,
    today,
    transactionId,
  }: SettlePaymentInput): Promise<void> {
    const { schedule, payment } = await this.overduePayment({ recurringId, date: due, today });
    if (transactionId === null) {
      await this.database.insert(schema.settledPayments).values({ recurringId, date: due });
      return;
    }
    const options = await this.couldPay({ schedule, payment, today });
    const transaction = options.find((option) => option.id === transactionId);
    if (!transaction) {
      throw new BadRequestError('That transaction can’t be matched to this payment');
    }
    await this.database
      .insert(schema.settledPayments)
      .values({ recurringId, date: due, transactionId });
    await this.database
      .update(schema.transactions)
      .set({ recurringId })
      .where(eq(schema.transactions.id, transactionId));
    if (!isCategoryKept(transaction)) {
      await this.categoriseAsPlanned({
        transaction,
        recurringTransaction: schedule,
        paymentChange: payment,
      });
    }
  }

  public async unsettlePayment(recurringId: string, due: IsoDate): Promise<string | null> {
    const [removed] = await this.database
      .delete(schema.settledPayments)
      .where(
        and(
          eq(schema.settledPayments.recurringId, recurringId),
          eq(schema.settledPayments.date, due),
        ),
      )
      .returning();
    if (!removed) {
      throw new NotFoundError('Settled payment', due);
    }
    return removed.transactionId;
  }

  private async overduePayment({
    recurringId,
    date,
    today,
  }: OverduePaymentInput): Promise<{ schedule: RecurringTransaction; payment: PaymentChange }> {
    const { schedule, settled } = await this.repository.schedules.scheduleAndSettled(recurringId);
    const [payment] = payments({ schedule, from: date, to: date });
    if (!payment || date >= today) {
      throw new BadRequestError(`${schedule.name} has no overdue payment on that date`);
    }
    if (isPaid({ schedule, due: date, paid: settled })) {
      throw new BadRequestError('That payment has already been matched or dismissed');
    }
    return { schedule, payment };
  }

  private async changeable(
    recurringId: string,
    due: IsoDate,
  ): Promise<{ schedule: RecurringTransaction; settled: IsoDate[] }> {
    const found = await this.repository.schedules.scheduleAndSettled(recurringId);
    const { schedule, settled } = found;
    const [usual] = payments({ schedule: { ...schedule, changes: [] }, from: due, to: due });
    if (!usual) {
      throw new BadRequestError(`${schedule.name} has no payment on that date`);
    }
    const { date } = schedule.changes?.find((change) => change.due === due) ?? usual;
    if (isPaid({ schedule, due: date, paid: settled })) {
      throw new BadRequestError('That payment has already been matched or dismissed');
    }
    return found;
  }

  private async couldPay({ schedule, payment, today }: CouldPayInput): Promise<Transaction[]> {
    const candidates = await this.unusedTransactions({ schedule, payment, today });
    const tolerance = toleranceDays(schedule.frequency);
    const isPayingNothing = ({ recurringId, date }: Transaction) =>
      recurringId === null ||
      payments({ schedule, from: addDays(date, -tolerance), to: addDays(date, tolerance) })
        .length === 0;
    const distance = (transaction: Transaction) =>
      pairDistance(
        { date: payment.date, amount: payment.amount ?? transaction.amount, payee: schedule.name },
        { ...transaction, payee: originalPayee(transaction) },
      );
    return candidates
      .filter((candidate) => isPayingNothing(candidate))
      .toSorted((first, second) => distance(first) - distance(second));
  }

  private async unusedTransactions({
    schedule,
    payment,
    today,
  }: UnusedTransactionsInput): Promise<Transaction[]> {
    const { transactions, settledPayments } = schema;
    const unlinked = or(
      isNull(transactions.recurringId),
      eq(transactions.recurringId, schedule.id),
    );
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
          goingTheSameWay(payment.amount),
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
        parts.map((part) => wholePart(part)),
      );
    } else if (categoryId !== null) {
      await this.repository.transactionEdits.updateTransaction(id, { categoryId });
    }
  }
}
