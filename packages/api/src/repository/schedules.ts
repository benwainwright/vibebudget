import {
  hasText,
  type RecurringTransaction,
  type RecurringInput,
  type UpdateRecurringInput,
  type IsoDate,
  type PaymentChangeInput,
  requirePresent,
} from '@budget/core';
import { RECURRING_COLUMNS, createId, ON_BOOKS } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { asc, sql, eq, isNotNull, and, notInArray, desc, isNull } from 'drizzle-orm';
import { BadRequestError, NotFoundError } from '#src/errors.ts';
import { putBefore, reorder } from './reorder.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

export interface RecurringMatch {
  recurringId: string | null;
  date: string;
  transaction: { date: string; amount: number } | null;
  dismissed: boolean;
  byHand: boolean;
}

interface NewSchedule {
  readonly input: RecurringInput;
  readonly before: string | null;
  readonly changes: readonly (PaymentChangeInput & { readonly due: IsoDate })[];
  readonly dismissed: IsoDate | null;
  readonly today: IsoDate;
}

const LINKED = and(isNotNull(schema.transactions.recurringId), ON_BOOKS);

export class SchedulesStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async listRecurring(): Promise<RecurringTransaction[]> {
    const [schedules, changes] = await Promise.all([
      this.database
        .select(RECURRING_COLUMNS)
        .from(schema.recurringTransactions)
        .orderBy(asc(schema.recurringTransactions.sortOrder), asc(schema.recurringTransactions.id)),
      this.database.select().from(schema.paymentChanges).orderBy(asc(schema.paymentChanges.due)),
    ]);
    return schedules.map((schedule) => ({
      ...schedule,
      changes: changes.filter((change) => change.recurringId === schedule.id).map(({ recurringId: _recurringId, ...change }) => change),
    }));
  }

  public async createRecurring(input: RecurringInput): Promise<RecurringTransaction> {
    await this.repository.categories.requireCategory(input.categoryId, true);
    const [last] = await this.database
      .select({ next: sql<number>`coalesce(max(${schema.recurringTransactions.sortOrder}), 0) + 1` })
      .from(schema.recurringTransactions);
    const [row] = await this.database
      .insert(schema.recurringTransactions)
      .values({ id: createId(), ...input, sortOrder: requirePresent(last).next })
      .returning(RECURRING_COLUMNS);
    return requirePresent(row);
  }

  public async createWithPayments({ input, before, changes, dismissed, today }: NewSchedule): Promise<RecurringTransaction> {
    return this.repository.runAtOnce(async ({ schedules, schedulePayments }) => {
      const created = await schedules.createRecurring(input);
      await schedules.putRecurringBefore(created.id, before);
      for (const { due, ...change } of changes) {
        await schedulePayments.changePayment({ recurringId: created.id, due, change });
      }
      if (dismissed !== null) {
        await schedulePayments.settlePayment({ recurringId: created.id, due: dismissed, today, transactionId: null });
      }
      return created;
    });
  }

  public async updateRecurring(recurringId: string, changes: UpdateRecurringInput): Promise<RecurringTransaction> {
    await this.repository.categories.requireCategory(changes.categoryId, true);
    const [current] = await this.database
      .select(RECURRING_COLUMNS)
      .from(schema.recurringTransactions)
      .where(eq(schema.recurringTransactions.id, recurringId));
    const { anchorDate, nextDate } = { ...current, ...changes };
    if (hasText(anchorDate) && hasText(nextDate) && (hasText(changes.anchorDate) || hasText(changes.nextDate)) && nextDate <= anchorDate) {
      throw new BadRequestError('The next payment must come after the first');
    }
    const [row] = await this.database
      .update(schema.recurringTransactions)
      .set(changes)
      .where(eq(schema.recurringTransactions.id, recurringId))
      .returning(RECURRING_COLUMNS);
    if (!row) {
      throw new NotFoundError('Scheduled payment', recurringId);
    }
    return row;
  }

  public async deleteRecurring(recurringId: string): Promise<void> {
    const deleted = await this.database
      .delete(schema.recurringTransactions)
      .where(eq(schema.recurringTransactions.id, recurringId))
      .returning({ id: schema.recurringTransactions.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Scheduled payment', recurringId);
    }
  }

  public async reorderRecurring(ids: readonly string[]): Promise<RecurringTransaction[]> {
    await reorder({ database: this.database, table: schema.recurringTransactions, ids });
    return this.listRecurring();
  }

  public async unlinkRecurring(recurringId: string): Promise<void> {
    const byHand = this.database
      .select({ id: schema.settledPayments.transactionId })
      .from(schema.settledPayments)
      .where(isNotNull(schema.settledPayments.transactionId));
    await this.database
      .update(schema.transactions)
      .set({ recurringId: null })
      .where(and(eq(schema.transactions.recurringId, recurringId), notInArray(schema.transactions.id, byHand)));
  }

  public async getScheduleAndSettled(recurringId: string): Promise<{ schedule: RecurringTransaction; settled: IsoDate[] }> {
    const [schedules, matches] = await Promise.all([this.listRecurring(), this.listRecurringMatches()]);
    const schedule = schedules.find((candidate) => candidate.id === recurringId);
    if (!schedule) {
      throw new NotFoundError('Scheduled payment', recurringId);
    }
    return { schedule, settled: matches.filter((match) => match.recurringId === recurringId).map((match) => match.date) };
  }

  public async listRecurringMatches(): Promise<RecurringMatch[]> {
    const [seen, dismissed] = await Promise.all([
      this.database
        .select({
          recurringId: schema.transactions.recurringId,
          date: schema.transactions.date,
          amount: schema.transactions.amount,
          due: schema.settledPayments.date,
        })
        .from(schema.transactions)
        .leftJoin(schema.settledPayments, eq(schema.settledPayments.transactionId, schema.transactions.id))
        .where(LINKED)
        .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt)),
      this.database.select().from(schema.settledPayments).where(isNull(schema.settledPayments.transactionId)),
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

  private async putRecurringBefore(id: string, before: string | null): Promise<void> {
    if (before !== null) {
      await putBefore({ database: this.database, table: schema.recurringTransactions, id, before });
    }
  }
}
