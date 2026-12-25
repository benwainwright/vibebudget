import { wholePart } from './shared.ts';
import type { TransactionRow } from './shared.ts';
import { claimEach } from './claim-each.ts';
import * as schema from '../db/schema.ts';
import { and, eq, inArray, sql, notInArray } from 'drizzle-orm';
import { type ImportedTransaction, IMPORT_BATCH, id, ON_BOOKS, daysApart, TRANSFER_MATCH_DAYS } from './shared.ts';
import { isPaid, fitSplits, type Transaction, originalPayee, SPLIT_CATEGORY_ID } from '@budget/core';
import { NotFoundError } from '../errors.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** A new transaction that a schedule claimed. */
interface ArrivedPayment {
  id: string;
  recurringId: string;
  date: string;
  amount: number;
}

/** Payments you planned, but for any you've chosen a category for since. */
function arrivedPayments(
  imported: readonly ImportedTransaction[],
  inserted: readonly { id: string; importId: string }[],
): ArrivedPayment[] {
  const idByImport = new Map(inserted.map((row) => [row.importId, row.id]));
  return imported.flatMap(({ importId, recurringId, categoryByHand, date, amount }) => {
    const transactionId = idByImport.get(importId);
    return transactionId && recurringId && !categoryByHand ? [{ id: transactionId, recurringId, date, amount }] : [];
  });
}

/** The made-up side of a transfer for the same amount dated closest to a transaction, within a few days. */
function closestSide(transaction: ImportedTransaction, sides: readonly TransactionRow[]): TransactionRow | undefined {
  const distance = (side: TransactionRow) => daysApart(side.date, transaction.date);
  return sides
    .filter((side) => side.amount === transaction.amount && distance(side) <= TRANSFER_MATCH_DAYS)
    .sort((a, b) => distance(a) - distance(b))[0];
}

/** Bringing in transactions from the bank. */
export class ImportsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /** Which of these bank ids an account already has a transaction for. */
  async knownImports(accountId: string, importIds: readonly string[]): Promise<Set<string>> {
    if (importIds.length === 0) return new Set();
    const rows = await this.db
      .select({ importId: schema.transactions.importId })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), inArray(schema.transactions.importId, [...importIds])));
    return new Set(rows.map((row) => row.importId as string));
  }

  /**
   * Inserts bank transactions, skipping any already imported. Returns how many were new.
   */
  async importTransactions(accountId: string, imported: readonly ImportedTransaction[]): Promise<number> {
    return (await this.importNew(accountId, imported)).length;
  }

  /**
   * Inserts bank transactions, skipping any already imported, and returns the
   * import ids of the new ones. Rows go in batches: a year of history in one
   * statement overflows Drizzle's query builder. With `spending`, none of them
   * can be the other side of a transfer, however alike.
   */
  async importNew(accountId: string, imported: readonly ImportedTransaction[], { spending = false } = {}): Promise<string[]> {
    const wanted = await this.withoutDeleted(accountId, imported);
    await this.settleByBank(accountId, wanted);
    const unclaimed = spending ? wanted : await this.claimTransferSides(accountId, wanted);
    const fresh = await this.repository.typedIn.claimTypedIn(accountId, unclaimed);
    return [
      ...(await this.importTransfers(
        accountId,
        fresh.filter((transaction) => transaction.transferAccountId),
      )),
      ...(await this.importInBatches(
        accountId,
        fresh.filter((transaction) => !transaction.transferAccountId),
      )),
    ];
  }

  private async withoutDeleted(accountId: string, imported: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    const rows = await this.db
      .select({ importId: schema.deletedImports.importId })
      .from(schema.deletedImports)
      .where(eq(schema.deletedImports.accountId, accountId));
    const deleted = new Set(rows.map((row) => row.importId));
    return imported.filter((transaction) => !deleted.has(transaction.importId));
  }

  /** Saves both sides of each transfer together: with only one, the money looks spent, and is missing from Ready to Assign. */
  private async importTransfers(accountId: string, transfers: readonly ImportedTransaction[]): Promise<string[]> {
    const added: string[] = [];
    for (const transfer of transfers) {
      await this.repository.atOnce(async (repository) => {
        for (const row of await repository.imports.insertFromBank(accountId, [transfer])) {
          added.push(row.importId);
          await repository.transfers.makeTransfer(row.id, transfer.transferAccountId as string);
        }
      });
    }
    return added;
  }

  private async importInBatches(accountId: string, transactions: readonly ImportedTransaction[]): Promise<string[]> {
    const added: string[] = [];
    for (let start = 0; start < transactions.length; start += IMPORT_BATCH) {
      const batch = transactions.slice(start, start + IMPORT_BATCH);
      const inserted = await this.insertFromBank(accountId, batch);
      added.push(...inserted.map((row) => row.importId));
      await this.splitAsPlanned(arrivedPayments(batch, inserted));
    }
    return added;
  }

  /** Inserts bank transactions as they are, leaving out any already there, and returns the new ones. */
  async insertFromBank(accountId: string, transactions: readonly ImportedTransaction[]): Promise<{ id: string; importId: string }[]> {
    const inserted = await this.db
      .insert(schema.transactions)
      .values(
        transactions.map(({ transferAccountId: _, ...transaction }) => ({
          id: id(),
          accountId,
          source: 'bank' as const,
          ...transaction,
          categoryId: transaction.categoryId ?? null,
          recurringId: transaction.recurringId ?? null,
        })),
      )
      .onConflictDoNothing({ target: [schema.transactions.accountId, schema.transactions.importId] })
      .returning({ id: schema.transactions.id, importId: schema.transactions.importId });
    return inserted as { id: string; importId: string }[];
  }

  /**
   * Splits new transactions that are payments you planned to split. Kept as
   * if you'd split them yourself, so rules leave them alone. Only the first
   * to pay each one is split.
   */
  private async splitAsPlanned(arrived: readonly ArrivedPayment[]): Promise<void> {
    if (arrived.length === 0) return;
    for (const { change, frequency } of await this.plannedSplits(arrived)) {
      const pays = (transaction: { date: string }) => isPaid({ frequency }, change.date, [transaction.date]);
      const payment = arrived.find((transaction) => transaction.recurringId === change.recurringId && pays(transaction));
      const splits = payment && fitSplits(change.splits, payment.amount);
      if (!splits) continue;
      const earlier = await this.earlierPayments(change.recurringId, arrived);
      if (!earlier.some(pays)) await this.repository.splits.splitTransaction(payment.id, splits.map(wholePart));
    }
  }

  /** Changes to the schedules of these payments that split them. */
  private plannedSplits(arrived: readonly ArrivedPayment[]) {
    const { paymentChanges, recurringTransactions } = schema;
    const recurringIds = arrived.map((transaction) => transaction.recurringId);
    return this.db
      .select({ change: paymentChanges, frequency: recurringTransactions.frequency })
      .from(paymentChanges)
      .innerJoin(recurringTransactions, eq(paymentChanges.recurringId, recurringTransactions.id))
      .where(and(inArray(paymentChanges.recurringId, recurringIds), sql`${paymentChanges.splits} <> '[]'::jsonb`));
  }

  /** When a schedule's payments arrived, but for the ones that just did. */
  private earlierPayments(recurringId: string, arrived: readonly ArrivedPayment[]) {
    const { transactions } = schema;
    const arrivedIds = arrived.map((transaction) => transaction.id);
    return this.db
      .select({ date: transactions.date })
      .from(transactions)
      .where(and(ON_BOOKS, eq(transactions.recurringId, recurringId), notInArray(transactions.id, arrivedIds)));
  }

  /**
   * Settles a pending payment now, rather than waiting for the bank: it goes
   * in the ledger as the bank's would, with the category it has, or becomes
   * the one typed in that it was paired with. When the bank settles it, the
   * bank's date and amount replace its own.
   */
  async settlePending(accountId: string, importId: string): Promise<Transaction> {
    const payment = (await this.repository.pending.listPending(accountId)).find((candidate) => candidate.importId === importId);
    if (!payment) throw new NotFoundError('Pending payment', importId);
    const { date, amount, memo, recurringId, categoryId, transferAccountId, chosen } = payment;
    // One typed in keeps its own payee and category.
    const own = payment.typedId === undefined ? { categoryId, transferAccountId, categoryByHand: chosen } : {};
    await this.importNew(accountId, [{ importId, date, amount, payee: originalPayee(payment), memo, recurringId, ...own }]);
    await this.repository.pending.removePending(accountId, importId);
    const [row] = await this.db
      .update(schema.transactions)
      .set({ settledByHand: true })
      .where(and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.importId, importId)))
      .returning({ id: schema.transactions.id });
    return this.repository.transactions.getTransaction((row as { id: string }).id);
  }

  /** Ones you settled yourself take the date and amount the bank settled them with. */
  private async settleByBank(accountId: string, imported: readonly ImportedTransaction[]): Promise<void> {
    const { transactions } = schema;
    if (imported.length === 0) return;
    const importIds = imported.map((transaction) => transaction.importId);
    const byHand = await this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), eq(transactions.settledByHand, true), inArray(transactions.importId, importIds)));
    for (const row of byHand) {
      const settled = imported.find((transaction) => transaction.importId === row.importId) as ImportedTransaction;
      await this.settleAs(row, settled);
    }
  }

  private async settleAs(row: TransactionRow, bank: ImportedTransaction): Promise<void> {
    const { transactions } = schema;
    // A split's parts add up to what it was; changing it is left to you.
    const amount = row.categoryId === SPLIT_CATEGORY_ID ? row.amount : bank.amount;
    await this.db.update(transactions).set({ date: bank.date, amount, settledByHand: false }).where(eq(transactions.id, row.id));
    if (row.transferId === null) return;
    // The other side this app made follows it.
    await this.db
      .update(transactions)
      .set({ date: bank.date, amount: -amount })
      .where(and(eq(transactions.id, row.transferId), eq(transactions.madeForTransfer, true)));
  }

  /**
   * When the bank sends a transaction that is the other side of a transfer
   * this app already made up (cash taken out, say, before the cash account's
   * bank caught up), the made-up side becomes the bank's. Returns the rest.
   */
  private async claimTransferSides(accountId: string, imported: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    const { transactions } = schema;
    const waiting = await this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), eq(transactions.madeForTransfer, true)));
    if (waiting.length === 0) return [...imported];
    const known = await this.knownImports(
      accountId,
      imported.map((transaction) => transaction.importId),
    );
    const { claimed, rest } = claimEach(imported, waiting, (transaction, left) =>
      known.has(transaction.importId) ? undefined : closestSide(transaction, left),
    );
    for (const { transaction, row } of claimed) {
      const { importId, date, payee } = transaction;
      await this.db
        .update(transactions)
        .set({ source: 'bank', madeForTransfer: false, importId, date, payee })
        .where(eq(transactions.id, row.id));
    }
    return rest;
  }
}
