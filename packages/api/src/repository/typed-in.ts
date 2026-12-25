import { sum, type Minor } from '@budget/core';
import { claimEach } from './claim-each.ts';
import { SHOWN_PAIR_OPTIONS, sameAccountFirst } from './pair-order.ts';
import {
  type HandEntryInput,
  type Transaction,
  addDays,
  PAIR_PICK_DAYS,
  canPairByItself,
  pairDistance,
  type IsoDate,
  SPLIT_CATEGORY_ID,
} from '@budget/core';
import * as schema from '../db/schema.ts';
import { eq, and, isNull, sql, lt, gte, lte } from 'drizzle-orm';
import { NEWEST_FIRST, toTransaction, type TransactionRow, STARTING_BALANCE_ID, type ImportedTransaction } from './shared.ts';
import { BadRequestError } from '../errors.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

const FIRST_DAY = '0000-01-01';
const LAST_DAY = '9999-12-31';

/** What was typed in, to compare with the bank's. */
interface TypedEntry {
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  split: boolean;
}

/** A transaction the bank sent, whether it's in the ledger already or just arrived. */
type BankTransaction = Omit<ImportedTransaction, 'importId'> & { importId: string | null };

const withoutTransfer = <Part extends object>(part: Part) => ({ ...part, transferAccountId: null });

/** Whether one was paired with a payment while it was pending, so is surely it, unless a split no longer adds up. */
const isSettledAs = (typed: TransactionRow, transaction: ImportedTransaction): boolean =>
  typed.pendingImportId === transaction.importId && (typed.categoryId !== SPLIT_CATEGORY_ID || typed.amount === transaction.amount);

/** The likeliest of those typed in that surely is the bank's transaction. */
const closestTyped = (transaction: ImportedTransaction, waiting: readonly TransactionRow[]): TransactionRow | undefined =>
  waiting
    .filter((typed) => canPairByItself({ ...typed, split: typed.categoryId === SPLIT_CATEGORY_ID }, transaction))
    .sort((a, b) => pairDistance(a, transaction) - pairDistance(b, transaction))[0];

/**
 * One typed in, as the bank's transaction it turned out to be. With no
 * category typed in, it's the rules' and schedules' to choose, but for a
 * transfer, which needs its other side.
 */
function asTheBanks(typed: TransactionRow, bank: BankTransaction) {
  const { categoryId = null, categoryByHand = false } = bank;
  return {
    source: 'bank' as const,
    importId: bank.importId,
    date: bank.date,
    amount: bank.amount,
    memo: typed.memo || bank.memo,
    recurringId: typed.recurringId ?? bank.recurringId ?? null,
    potId: bank.potId ?? null,
    ...(typed.categoryId === null && !bank.transferAccountId ? { categoryId, categoryByHand } : {}),
    awaitingBank: false,
    pendingImportId: null,
    paired: true,
  };
}

/** Transactions typed in by hand, and pairing them with the bank’s. */
export class TypedInStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /**
   * Adds a transaction typed in by hand. In an account the bank sends
   * transactions for, it waits for the bank's to pair with, and pairs at once
   * with one already here that is surely it.
   */
  async addByHand({ splits, ...fields }: HandEntryInput): Promise<Transaction> {
    const account = await this.repository.accounts.getAccount(fields.accountId);
    const isSplit = splits.length > 0;
    const created = await this.repository.transactionEdits.createTransaction({
      ...fields,
      categoryId: isSplit ? null : fields.categoryId,
      memo: '',
      tags: [],
      transferAccountId: null,
    });
    if (isSplit) await this.repository.splits.splitTransaction(created.id, splits.map(withoutTransfer));
    if (account.bank === null) return this.repository.transactions.getTransaction(created.id);
    await this.db.update(schema.transactions).set({ awaitingBank: true }).where(eq(schema.transactions.id, created.id));
    const match = await this.surelyTheBanks(created.id, { ...fields, split: isSplit });
    if (match) return this.pair(created.id, match.id);
    await this.repository.pendingPairs.pairPendingByItself(fields.accountId);
    return this.repository.transactions.getTransaction(created.id);
  }

  /** The bank's transaction that one just typed in surely is, if it's here. */
  private async surelyTheBanks(typedId: string, typed: TypedEntry): Promise<TransactionRow | undefined> {
    // Only ones dated the same day or later: an earlier one is more likely a payment before this one.
    const candidates = await this.pairable(typedId, typed.date, addDays(typed.date, PAIR_PICK_DAYS));
    return candidates
      .filter((bank) => bank.accountId === typed.accountId && canPairByItself(typed, bank))
      .sort((a, b) => pairDistance(typed, a) - pairDistance(typed, b))[0];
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
    return this.repository.splits.withSplits(rows.map(toTransaction));
  }

  async awaitingRow(typedId: string): Promise<TransactionRow> {
    const typed = await this.repository.transactions.transactionRow(typedId);
    if (!typed.awaitingBank) throw new BadRequestError('That transaction isn’t waiting for the bank’s');
    return typed;
  }

  /** The bank's transactions not yet paired with one typed in, from `from` to `to`, going the same way as `typedId`. */
  private async pairable(typedId: string, from: IsoDate, to: IsoDate): Promise<TransactionRow[]> {
    const typed = await this.repository.transactions.transactionRow(typedId);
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
      .sort((a, b) => sameAccountFirst(typed, a, b) || pairDistance(typed, a) - pairDistance(typed, b))
      .slice(0, SHOWN_PAIR_OPTIONS)
      .map(toTransaction);
  }

  /**
   * Pairs a transaction typed in with the bank's, which it then stands in for:
   * the bank's amount, date, account and id, with the payee, category, split
   * and note typed in. A split whose parts no longer add up needs new `splits`.
   */
  async pair(typedId: string, bankId: string, splits?: HandEntryInput['splits']): Promise<Transaction> {
    const typed = await this.awaitingRow(typedId);
    const bank = (await this.pairable(typedId, FIRST_DAY, LAST_DAY)).find((row) => row.id === bankId);
    if (!bank) throw new BadRequestError('That bank transaction can’t be paired: it may be paired already, or go the other way');
    const isSplit = typed.categoryId === SPLIT_CATEGORY_ID;
    const parts = splits ?? (await this.repository.transactions.getTransaction(typedId)).splits;
    if (isSplit && sum(parts.map((part) => part.amount)) !== bank.amount) {
      throw new BadRequestError('Change the parts of the split so they add up to the bank’s amount');
    }
    await this.replaceWithTyped(bank, typed);
    if (isSplit) await this.repository.splits.splitTransaction(typedId, parts.map(withoutTransfer));
    return this.repository.transactions.getTransaction(typedId);
  }

  private async replaceWithTyped(bank: TransactionRow, typed: TransactionRow): Promise<void> {
    const { transactions, settledPayments } = schema;
    // A scheduled payment matched to the bank's is now paid by the one typed in.
    await this.db.update(settledPayments).set({ transactionId: typed.id }).where(eq(settledPayments.transactionId, bank.id));
    // Removed outright, not remembered as deleted: its id lives on in the one typed in.
    await this.db.delete(transactions).where(eq(transactions.id, bank.id));
    await this.db
      .update(transactions)
      .set({
        ...asTheBanks(typed, bank),
        accountId: bank.accountId,
        note: typed.note || bank.note,
        tags: [...new Set([...typed.tags, ...bank.tags])],
      })
      .where(eq(transactions.id, typed.id));
  }

  /** Stops a transaction typed in waiting for the bank's, such as cash the bank will never see. */
  async keepWithoutBank(typedId: string): Promise<Transaction> {
    await this.awaitingRow(typedId);
    await this.db
      .update(schema.transactions)
      .set({ awaitingBank: false, pendingImportId: null })
      .where(eq(schema.transactions.id, typedId));
    return this.repository.transactions.getTransaction(typedId);
  }

  /**
   * When the bank sends a transaction that is surely one typed in and waiting,
   * the one typed in becomes the bank's, keeping its payee, category and
   * split. Returns the rest.
   */
  async claimTypedIn(accountId: string, imported: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    const { transactions } = schema;
    const waiting = await this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), eq(transactions.awaitingBank, true)));
    if (waiting.length === 0 || imported.length === 0) return [...imported];
    const known = await this.repository.imports.knownImports(
      accountId,
      imported.map((transaction) => transaction.importId),
    );
    const { claimed, rest } = claimEach(imported, waiting, (transaction, left) =>
      known.has(transaction.importId)
        ? undefined
        : (left.find((typed) => isSettledAs(typed, transaction)) ?? closestTyped(transaction, left)),
    );
    for (const { transaction, row } of claimed) {
      await this.db.update(transactions).set(asTheBanks(row, transaction)).where(eq(transactions.id, row.id));
    }
    return rest;
  }
}
