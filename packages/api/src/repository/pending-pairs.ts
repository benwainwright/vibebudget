import { claimEach, type Claim } from './claim-each.ts';
import { SHOWN_PAIR_OPTIONS, isSurelyTheSame, likeliestFirst, sameAccountThenNearest } from './pair-order.ts';
import { type TransactionRow, pendingKey, type PendingKey } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { required, SPLIT_CATEGORY_ID, originalPayee, type PendingTransaction, type Transaction } from '@budget/core';
import { NotFoundError, BadRequestError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

const withBankPayee = (payment: PendingTransaction): PendingTransaction => ({ ...payment, payee: originalPayee(payment) });

const isSameDirection = (first: { amount: number }, second: { amount: number }) => first.amount < 0 === second.amount < 0;

function claimSameAccountFirst(
  payments: readonly PendingTransaction[],
  waiting: readonly TransactionRow[],
): Claim<PendingTransaction, TransactionRow>[] {
  const surest = (payment: PendingTransaction, left: readonly TransactionRow[]) =>
    left.filter((typed) => isSurelyTheSame(typed, payment)).toSorted(sameAccountThenNearest(payment))[0];
  const inSameAccount = claimEach({
    arrived: payments,
    waiting,
    findMatch: (payment, left) =>
      surest(
        payment,
        left.filter((typed) => typed.accountId === payment.accountId),
      ),
  });
  const taken = new Set(inSameAccount.claimed.map(({ row }) => row.id));
  const elsewhere = claimEach({
    arrived: inSameAccount.rest,
    waiting: waiting.filter((typed) => !taken.has(typed.id)),
    findMatch: surest,
  });
  return [...inSameAccount.claimed, ...elsewhere.claimed];
}

export class PendingPairsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async settledPayment(accountId: string, importId: string): Promise<Transaction> {
    const [row] = await this.database
      .select({ id: schema.transactions.id })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.importId, importId)));
    if (!row) {
      throw new NotFoundError('Pending payment', importId);
    }
    return this.repository.transactions.getTransaction(row.id);
  }

  public async pendingTaken(): Promise<Map<string, TransactionRow>> {
    const rows = await this.database
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.awaitingBank, true), isNotNull(schema.transactions.pendingImportId)));
    return new Map(rows.map((row) => [pendingKey({ accountId: row.accountId, importId: required(row.pendingImportId) }), row]));
  }

  public async pairPendingByItself(accountId: string): Promise<void> {
    const accountIds = await this.repository.pots.accountWithItsPots(accountId);
    const waiting = await this.database
      .select()
      .from(schema.transactions)
      .where(
        and(
          inArray(schema.transactions.accountId, accountIds),
          eq(schema.transactions.awaitingBank, true),
          isNull(schema.transactions.pendingImportId),
        ),
      );
    if (waiting.length === 0) {
      return;
    }
    const free = await this.freePayments(accountIds);
    for (const { transaction: payment, row: typed } of claimSameAccountFirst(free, waiting)) {
      await this.database
        .update(schema.transactions)
        .set({ accountId: payment.accountId, pendingImportId: payment.importId })
        .where(eq(schema.transactions.id, typed.id));
    }
  }

  public async pendingPairOptions(typedId: string): Promise<PendingTransaction[]> {
    const typed = await this.repository.typedIn.awaitingRow(typedId);
    const taken = await this.pendingTaken();
    const pending = await this.repository.pending.listPending();
    return pending
      .filter((payment) => isSameDirection(payment, typed) && !taken.has(pendingKey(payment)))
      .toSorted((first, second) => likeliestFirst(typed)(withBankPayee(first), withBankPayee(second)))
      .slice(0, SHOWN_PAIR_OPTIONS);
  }

  public async pairWithPending(typedId: string, { accountId, importId }: PendingKey): Promise<Transaction> {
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
      throw new BadRequestError('A split can pair with the bank’s payment once the amounts match, or once it settles');
    }
    await this.database
      .update(schema.transactions)
      .set({ accountId: payment.accountId, pendingImportId: payment.importId })
      .where(eq(schema.transactions.id, typedId));
    return this.repository.transactions.getTransaction(typedId);
  }

  private async freePayments(accountIds: readonly string[]): Promise<PendingTransaction[]> {
    const taken = await this.pendingTaken();
    const pending = await this.repository.pending.listPending();
    return pending
      .filter((payment) => accountIds.includes(payment.accountId) && !taken.has(pendingKey(payment)))
      .map((payment) => withBankPayee(payment));
  }
}
