import { SHOWN_PAIR_OPTIONS, sameAccountFirst } from './pair-order.ts';
import { type TransactionRow, pendingKey, type PendingKey } from './shared.ts';
import * as schema from '../db/schema.ts';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { SPLIT_CATEGORY_ID, originalPayee, canPairByItself, pairDistance, type PendingTransaction, type Transaction } from '@budget/core';
import { NotFoundError, BadRequestError } from '../errors.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

const goesTheSameWay = (a: { amount: number }, b: { amount: number }) => a.amount < 0 === b.amount < 0;

/** Transactions typed in, and the pending payments they're paired with. */
export class PendingPairsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /** Pending payments already paired with a transaction typed in, by `pendingKey`. */
  async pendingTaken(): Promise<Map<string, TransactionRow>> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.awaitingBank, true), isNotNull(schema.transactions.pendingImportId)));
    return new Map(rows.map((row) => [pendingKey({ accountId: row.accountId, importId: row.pendingImportId as string }), row]));
  }

  /** Pairs transactions typed in and waiting with the account's pending payments that are surely them. */
  async pairPendingByItself(accountId: string): Promise<void> {
    const waiting = (
      await this.db
        .select()
        .from(schema.transactions)
        .where(
          and(
            eq(schema.transactions.accountId, accountId),
            eq(schema.transactions.awaitingBank, true),
            isNull(schema.transactions.pendingImportId),
          ),
        )
    ).map((row) => ({ ...row, split: row.categoryId === SPLIT_CATEGORY_ID }));
    if (waiting.length === 0) return;
    const taken = await this.pendingTaken();
    const free = (await this.repository.pending.listPending(accountId))
      .filter((payment) => !taken.has(pendingKey(payment)))
      .map((payment) => ({ ...payment, payee: originalPayee(payment) }));
    for (const payment of free) {
      const [typed] = waiting
        .filter((candidate) => canPairByItself(candidate, payment))
        .sort((a, b) => pairDistance(a, payment) - pairDistance(b, payment));
      if (!typed) continue;
      waiting.splice(waiting.indexOf(typed), 1);
      await this.db.update(schema.transactions).set({ pendingImportId: payment.importId }).where(eq(schema.transactions.id, typed.id));
    }
  }

  /** The bank's pending payments a transaction typed in could be, likeliest first. */
  async pendingPairOptions(typedId: string): Promise<PendingTransaction[]> {
    const typed = await this.repository.typedIn.awaitingRow(typedId);
    const taken = await this.pendingTaken();
    const distance = (payment: PendingTransaction) => pairDistance(typed, { ...payment, payee: originalPayee(payment) });
    return (await this.repository.pending.listPending())
      .filter((payment) => goesTheSameWay(payment, typed) && !taken.has(pendingKey(payment)))
      .sort((a, b) => sameAccountFirst(typed, a, b) || distance(a) - distance(b))
      .slice(0, SHOWN_PAIR_OPTIONS);
  }

  /**
   * Pairs a transaction typed in with a payment the bank hasn't settled yet.
   * It stays off the books, as the payment does, and becomes the bank's
   * transaction when the payment settles, keeping what was typed in. Until
   * then the payment shows the payee and category typed in.
   */
  async pairWithPending(typedId: string, { accountId, importId }: PendingKey): Promise<Transaction> {
    const typed = await this.repository.typedIn.awaitingRow(typedId);
    const [payment] = (await this.repository.pending.listPending(accountId)).filter((row) => row.importId === importId);
    if (!payment) throw new NotFoundError('Pending payment', importId);
    if (!goesTheSameWay(payment, typed)) throw new BadRequestError('That payment goes the other way');
    const holder = (await this.pendingTaken()).get(pendingKey(payment));
    if (holder && holder.id !== typedId) throw new BadRequestError('That pending payment is already paired');
    if (typed.categoryId === SPLIT_CATEGORY_ID && payment.amount !== typed.amount) {
      throw new BadRequestError('A split can pair with the bank’s payment once the amounts match, or once it settles');
    }
    await this.db
      .update(schema.transactions)
      .set({ accountId: payment.accountId, pendingImportId: payment.importId })
      .where(eq(schema.transactions.id, typedId));
    return this.repository.transactions.getTransaction(typedId);
  }
}
