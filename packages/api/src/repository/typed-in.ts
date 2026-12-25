import {
  SPLIT_CATEGORY_ID,
  addDays,
  canPairByItself,
  originalPayee,
  pairDistance,
  PAIR_PICK_DAYS,
  type HandEntryInput,
  type IsoDate,
  type PendingTransaction,
  type Transaction,
} from '@budget/core';
import { and, eq, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import {
  type TransactionRow,
  type ImportedTransaction,
  STARTING_BALANCE_ID,
  type PendingKey,
  toTransaction,
  pendingKey,
  NEWEST_FIRST,
} from './shared.ts';
import { TransactionStore } from './transactions.ts';

/** Transactions typed in by hand, and pairing them with the bank’s. */
export class TypedInStore extends TransactionStore {
  /**
   * Adds a transaction typed in by hand. In an account the bank sends
   * transactions for, it waits for the bank's to pair with, and pairs at once
   * with one already here that is surely it.
   */
  async addByHand(input: HandEntryInput): Promise<Transaction> {
    const { splits, ...fields } = input;
    const account = await this.getAccount(fields.accountId);
    const created = await this.createTransaction({
      ...fields,
      categoryId: splits.length > 0 ? null : fields.categoryId,
      memo: '',
      tags: [],
      transferAccountId: null,
    });
    if (splits.length > 0)
      await this.splitTransaction(
        created.id,
        splits.map((split) => ({ ...split, transferAccountId: null })),
      );
    if (account.bank === null) return this.getTransaction(created.id);
    await this.db.update(schema.transactions).set({ awaitingBank: true }).where(eq(schema.transactions.id, created.id));
    const typed = { ...fields, split: splits.length > 0 };
    // Only ones dated the same day or later: an earlier one is more likely a payment before this one.
    const [match] = (await this.pairable(created.id, fields.date, addDays(fields.date, PAIR_PICK_DAYS)))
      .filter((bank) => bank.accountId === fields.accountId && canPairByItself(typed, bank))
      .sort((a, b) => pairDistance(typed, a) - pairDistance(typed, b));
    if (match) return this.pair(created.id, match.id);
    await this.pairPendingByItself(fields.accountId);
    return this.getTransaction(created.id);
  }

  /**
   * Transactions typed in by hand that are waiting for the bank's, newest
   * first. Ones paired with a pending payment wait for it to settle instead.
   */
  async awaitingBank(): Promise<Transaction[]> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.awaitingBank, true), isNull(schema.transactions.pendingImportId)))
      .orderBy(...NEWEST_FIRST);
    return this.withSplits(rows.map(toTransaction));
  }

  protected async awaitingRow(typedId: string): Promise<TransactionRow> {
    const typed = await this.transactionRow(typedId);
    if (!typed.awaitingBank) throw new BadRequestError('That transaction isn’t waiting for the bank’s');
    return typed;
  }

  /** The bank's transactions not yet paired with one typed in, from `from` to `to`, going the same way as `typedId`. */
  protected async pairable(typedId: string, from: IsoDate, to: IsoDate): Promise<TransactionRow[]> {
    const typed = await this.transactionRow(typedId);
    return this.db
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.source, 'bank'),
          eq(schema.transactions.paired, false),
          isNull(schema.transactions.transferId),
          sql`${schema.transactions.importId} is distinct from ${STARTING_BALANCE_ID}`,
          sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`,
          typed.amount < 0 ? lt(schema.transactions.amount, 0) : gte(schema.transactions.amount, 0),
          gte(schema.transactions.date, from),
          lte(schema.transactions.date, to),
        ),
      );
  }

  /** The bank's transactions that a transaction typed in could be, likeliest first. */
  async pairOptions(typedId: string): Promise<Transaction[]> {
    const typed = await this.awaitingRow(typedId);
    const options = await this.pairable(typedId, addDays(typed.date, -PAIR_PICK_DAYS), addDays(typed.date, PAIR_PICK_DAYS));
    return options
      .sort(
        (a, b) =>
          Number(b.accountId === typed.accountId) - Number(a.accountId === typed.accountId) ||
          pairDistance(typed, a) - pairDistance(typed, b),
      )
      .slice(0, 20)
      .map(toTransaction);
  }

  /** The bank's pending payments a transaction typed in could be, likeliest first. */
  async pendingPairOptions(typedId: string): Promise<PendingTransaction[]> {
    const typed = await this.awaitingRow(typedId);
    const taken = await this.pendingTaken();
    const distance = (payment: PendingTransaction) => pairDistance(typed, { ...payment, payee: originalPayee(payment) });
    return (await this.listPending())
      .filter((payment) => payment.amount < 0 === typed.amount < 0 && !taken.has(pendingKey(payment)))
      .sort((a, b) => Number(b.accountId === typed.accountId) - Number(a.accountId === typed.accountId) || distance(a) - distance(b))
      .slice(0, 20);
  }

  /**
   * Pairs a transaction typed in with a payment the bank hasn't settled yet.
   * It stays off the books, as the payment does, and becomes the bank's
   * transaction when the payment settles, keeping what was typed in. Until
   * then the payment shows the payee and category typed in.
   */
  async pairWithPending(typedId: string, { accountId, importId }: PendingKey): Promise<Transaction> {
    const typed = await this.awaitingRow(typedId);
    const [payment] = (await this.listPending(accountId)).filter((row) => row.importId === importId);
    if (!payment) throw new NotFoundError('Pending payment', importId);
    if (payment.amount < 0 !== typed.amount < 0) throw new BadRequestError('That payment goes the other way');
    const holder = (await this.pendingTaken()).get(pendingKey(payment));
    if (holder && holder.id !== typedId) throw new BadRequestError('That pending payment is already paired');
    if (typed.categoryId === SPLIT_CATEGORY_ID && payment.amount !== typed.amount) {
      throw new BadRequestError('A split can pair with the bank’s payment once the amounts match, or once it settles');
    }
    await this.db
      .update(schema.transactions)
      .set({ accountId: payment.accountId, pendingImportId: payment.importId })
      .where(eq(schema.transactions.id, typedId));
    return this.getTransaction(typedId);
  }

  /**
   * Pairs a transaction typed in with the bank's, which it then stands in for:
   * the bank's amount, date, account and id, with the payee, category, split
   * and note typed in. A split whose parts no longer add up needs new `splits`.
   */
  async pair(typedId: string, bankId: string, splits?: HandEntryInput['splits']): Promise<Transaction> {
    const typed = await this.awaitingRow(typedId);
    const [bank] = await this.pairable(typedId, '0000-01-01', '9999-12-31').then((rows) => rows.filter((row) => row.id === bankId));
    if (!bank) throw new BadRequestError('That bank transaction can’t be paired: it may be paired already, or go the other way');
    const parts = splits ?? (await this.getTransaction(typedId)).splits;
    if (typed.categoryId === SPLIT_CATEGORY_ID && parts.reduce((total, part) => total + part.amount, 0) !== bank.amount) {
      throw new BadRequestError('Change the parts of the split so they add up to the bank’s amount');
    }
    // A scheduled payment matched to the bank's is now paid by the one typed in.
    await this.db.update(schema.settledPayments).set({ transactionId: typedId }).where(eq(schema.settledPayments.transactionId, bank.id));
    // Removed outright, not remembered as deleted: its id lives on in the one typed in.
    await this.db.delete(schema.transactions).where(eq(schema.transactions.id, bank.id));
    await this.db
      .update(schema.transactions)
      .set({
        accountId: bank.accountId,
        date: bank.date,
        amount: bank.amount,
        importId: bank.importId,
        source: 'bank',
        memo: typed.memo || bank.memo,
        note: typed.note || bank.note,
        tags: [...new Set([...typed.tags, ...bank.tags])],
        recurringId: typed.recurringId ?? bank.recurringId,
        potId: bank.potId,
        // With no category typed in, it's the rules' and schedules' to choose, as they have.
        ...(typed.categoryId === null ? { categoryId: bank.categoryId, categoryByHand: bank.categoryByHand } : {}),
        awaitingBank: false,
        pendingImportId: null,
        paired: true,
      })
      .where(eq(schema.transactions.id, typedId));
    if (typed.categoryId === SPLIT_CATEGORY_ID) {
      await this.splitTransaction(
        typedId,
        parts.map((part) => ({ ...part, transferAccountId: null })),
      );
    }
    return this.getTransaction(typedId);
  }

  /** Stops a transaction typed in waiting for the bank's, such as cash the bank will never see. */
  async keepWithoutBank(typedId: string): Promise<Transaction> {
    await this.awaitingRow(typedId);
    await this.db
      .update(schema.transactions)
      .set({ awaitingBank: false, pendingImportId: null })
      .where(eq(schema.transactions.id, typedId));
    return this.getTransaction(typedId);
  }

  /**
   * When the bank sends a transaction that is surely one typed in and waiting,
   * the one typed in becomes the bank's, keeping its payee, category and
   * split. Returns the rest.
   */
  protected async claimTypedIn(accountId: string, imported: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    const waiting = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.awaitingBank, true)));
    if (waiting.length === 0 || imported.length === 0) return [...imported];
    const known = new Set(
      (
        await this.db
          .select({ importId: schema.transactions.importId })
          .from(schema.transactions)
          .where(
            and(
              eq(schema.transactions.accountId, accountId),
              inArray(
                schema.transactions.importId,
                imported.map((t) => t.importId),
              ),
            ),
          )
      ).map((row) => row.importId),
    );
    const rest: ImportedTransaction[] = [];
    // One paired with the payment while it was pending is surely it, unless a split no longer adds up.
    const settled = (candidate: TransactionRow, transaction: ImportedTransaction) =>
      candidate.pendingImportId === transaction.importId &&
      (candidate.categoryId !== SPLIT_CATEGORY_ID || candidate.amount === transaction.amount);
    for (const transaction of imported) {
      const typed = known.has(transaction.importId)
        ? undefined
        : (waiting.find((candidate) => settled(candidate, transaction)) ??
          waiting
            .filter((candidate) => canPairByItself({ ...candidate, split: candidate.categoryId === SPLIT_CATEGORY_ID }, transaction))
            .sort((a, b) => pairDistance(a, transaction) - pairDistance(b, transaction))[0]);
      if (!typed) {
        rest.push(transaction);
        continue;
      }
      waiting.splice(waiting.indexOf(typed), 1);
      await this.db
        .update(schema.transactions)
        .set({
          source: 'bank',
          importId: transaction.importId,
          date: transaction.date,
          amount: transaction.amount,
          memo: typed.memo || transaction.memo,
          recurringId: typed.recurringId ?? transaction.recurringId ?? null,
          potId: transaction.potId ?? null,
          // With no category typed in, it's the rules' and schedules' to choose, but for a transfer, which needs its other side.
          ...(typed.categoryId === null && !transaction.transferAccountId
            ? { categoryId: transaction.categoryId ?? null, categoryByHand: transaction.categoryByHand ?? false }
            : {}),
          awaitingBank: false,
          pendingImportId: null,
          paired: true,
        })
        .where(eq(schema.transactions.id, typed.id));
    }
    return rest;
  }
}
