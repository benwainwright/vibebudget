import { SHOWN_PAIR_OPTIONS, sameAccountFirst } from './pair-order.ts';
import { type TransactionRow, pendingKey, type PendingKey } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import {
  required,
  SPLIT_CATEGORY_ID,
  originalPayee,
  canPairByItself,
  pairDistance,
  type PendingTransaction,
  type Transaction,
  firstDifference,
} from '@budget/core';
import { NotFoundError, BadRequestError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

const isSameDirection = (first: { amount: number }, second: { amount: number }) =>
  first.amount < 0 === second.amount < 0;

export class PendingPairsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async settledPayment(accountId: string, importId: string): Promise<Transaction> {
    const [row] = await this.database
      .select({ id: schema.transactions.id })
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          eq(schema.transactions.importId, importId),
        ),
      );
    if (!row) {
      throw new NotFoundError('Pending payment', importId);
    }
    return this.repository.transactions.getTransaction(row.id);
  }

  public async pendingTaken(): Promise<Map<string, TransactionRow>> {
    const rows = await this.database
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.awaitingBank, true),
          isNotNull(schema.transactions.pendingImportId),
        ),
      );
    return new Map(
      rows.map((row) => [
        pendingKey({ accountId: row.accountId, importId: required(row.pendingImportId) }),
        row,
      ]),
    );
  }

  public async pairPendingByItself(accountId: string): Promise<void> {
    const rows = await this.database
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          eq(schema.transactions.awaitingBank, true),
          isNull(schema.transactions.pendingImportId),
        ),
      );
    const waiting = rows.map((row) => ({ ...row, split: row.categoryId === SPLIT_CATEGORY_ID }));
    if (waiting.length === 0) {
      return;
    }
    const free = await this.freePayments(accountId);
    for (const payment of free) {
      const [typed] = waiting
        .filter((candidate) => canPairByItself(candidate, payment))
        .toSorted((first, second) => pairDistance(first, payment) - pairDistance(second, payment));
      if (!typed) {
        continue;
      }
      waiting.splice(waiting.indexOf(typed), 1);
      await this.database
        .update(schema.transactions)
        .set({ pendingImportId: payment.importId })
        .where(eq(schema.transactions.id, typed.id));
    }
  }

  public async pendingPairOptions(typedId: string): Promise<PendingTransaction[]> {
    const typed = await this.repository.typedIn.awaitingRow(typedId);
    const taken = await this.pendingTaken();
    const distance = (payment: PendingTransaction) =>
      pairDistance(typed, { ...payment, payee: originalPayee(payment) });
    const pending = await this.repository.pending.listPending();
    return pending
      .filter((payment) => isSameDirection(payment, typed) && !taken.has(pendingKey(payment)))
      .toSorted((first, second) =>
        firstDifference(
          sameAccountFirst({ typed, first, second }),
          distance(first) - distance(second),
        ),
      )
      .slice(0, SHOWN_PAIR_OPTIONS);
  }

  public async pairWithPending(
    typedId: string,
    { accountId, importId }: PendingKey,
  ): Promise<Transaction> {
    const typed = await this.repository.typedIn.awaitingRow(typedId);
    const pending = await this.repository.pending.listPending(accountId);
    const payment = pending.find((row) => row.importId === importId);
    if (!payment) {
      throw new NotFoundError('Pending payment', importId);
    }
    if (!isSameDirection(payment, typed)) {
      throw new BadRequestError('That payment goes the other way');
    }
    const takenPayments = await this.pendingTaken();
    const holder = takenPayments.get(pendingKey(payment));
    if (holder && holder.id !== typedId) {
      throw new BadRequestError('That pending payment is already paired');
    }
    if (typed.categoryId === SPLIT_CATEGORY_ID && payment.amount !== typed.amount) {
      throw new BadRequestError(
        'A split can pair with the bank’s payment once the amounts match, or once it settles',
      );
    }
    await this.database
      .update(schema.transactions)
      .set({ accountId: payment.accountId, pendingImportId: payment.importId })
      .where(eq(schema.transactions.id, typedId));
    return this.repository.transactions.getTransaction(typedId);
  }

  private async freePayments(accountId: string): Promise<PendingTransaction[]> {
    const taken = await this.pendingTaken();
    const pending = await this.repository.pending.listPending(accountId);
    return pending
      .filter((payment) => !taken.has(pendingKey(payment)))
      .map((payment) => ({ ...payment, payee: originalPayee(payment) }));
  }
}
