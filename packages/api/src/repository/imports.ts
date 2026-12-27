import { wholePart } from './shared.ts';
import type { TransactionRow } from './shared.ts';
import { claimEach } from './claim-each.ts';
import * as schema from '#src/db/schema.ts';
import { and, eq, inArray, sql, notInArray } from 'drizzle-orm';
import {
  type ImportedTransaction,
  IMPORT_BATCH,
  id,
  ON_BOOKS,
  daysApart,
  TRANSFER_MATCH_DAYS,
} from './shared.ts';
import {
  required,
  isPaid,
  fitSplits,
  type Transaction,
  originalPayee,
  SPLIT_CATEGORY_ID,
  hasText,
} from '@budget/core';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

interface ArrivedPayment {
  id: string;
  recurringId: string;
  date: string;
  amount: number;
}

function arrivedPayments(
  imported: readonly ImportedTransaction[],
  inserted: readonly { id: string; importId: string }[],
): ArrivedPayment[] {
  const idByImport = new Map(inserted.map((row) => [row.importId, row.id]));
  return imported
    .filter(
      ({ importId, recurringId, categoryByHand }) =>
        idByImport.has(importId) && hasText(recurringId) && categoryByHand !== true,
    )
    .map(({ importId, recurringId, date, amount }) => ({
      id: required(idByImport.get(importId)),
      recurringId: required(recurringId),
      date,
      amount,
    }));
}

function closestSide(
  transaction: ImportedTransaction,
  sides: readonly TransactionRow[],
): TransactionRow | undefined {
  const distance = (side: TransactionRow) => daysApart(side.date, transaction.date);
  return sides
    .filter((side) => side.amount === transaction.amount && distance(side) <= TRANSFER_MATCH_DAYS)
    .toSorted((first, second) => distance(first) - distance(second))[0];
}

export class ImportsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async knownImports(accountId: string, importIds: readonly string[]): Promise<Set<string>> {
    if (importIds.length === 0) {
      return new Set();
    }
    const rows = await this.database
      .select({ importId: schema.transactions.importId })
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          inArray(schema.transactions.importId, [...importIds]),
        ),
      );
    return new Set(rows.map((row) => required(row.importId)));
  }

  public async importTransactions(
    accountId: string,
    imported: readonly ImportedTransaction[],
  ): Promise<number> {
    const added = await this.importNew(accountId, imported);
    return added.length;
  }

  public async importNew(
    accountId: string,
    imported: readonly ImportedTransaction[],
  ): Promise<string[]> {
    const wanted = await this.settle(accountId, imported);
    return this.addNew(accountId, await this.claimTransferSides(accountId, wanted));
  }

  public async importSpending(
    accountId: string,
    imported: readonly ImportedTransaction[],
  ): Promise<string[]> {
    return this.addNew(accountId, await this.settle(accountId, imported));
  }

  public async insertFromBank(
    accountId: string,
    transactions: readonly ImportedTransaction[],
  ): Promise<{ id: string; importId: string }[]> {
    const inserted = await this.database
      .insert(schema.transactions)
      .values(
        transactions.map(({ transferAccountId: _transferAccountId, ...transaction }) => ({
          id: id(),
          accountId,
          source: 'bank' as const,
          ...transaction,
          categoryId: transaction.categoryId ?? null,
          recurringId: transaction.recurringId ?? null,
        })),
      )
      .onConflictDoNothing({
        target: [schema.transactions.accountId, schema.transactions.importId],
      })
      .returning({ id: schema.transactions.id, importId: schema.transactions.importId });
    return inserted.map((row) => ({ id: row.id, importId: required(row.importId) }));
  }

  public async settlePending(accountId: string, importId: string): Promise<Transaction> {
    const pending = await this.repository.pending.listPending(accountId);
    const payment = pending.find((candidate) => candidate.importId === importId);
    if (!payment) {
      return this.repository.pendingPairs.settledPayment(accountId, importId);
    }
    const { date, amount, bankPayee, memo, recurringId, categoryId, transferAccountId, chosen } =
      payment;
    const own =
      payment.typedId === undefined
        ? { categoryId, transferAccountId, categoryByHand: chosen }
        : {};
    await this.importNew(accountId, [
      {
        importId,
        date,
        amount,
        payee: originalPayee(payment),
        bankPayee,
        memo,
        recurringId,
        ...own,
      },
    ]);
    await this.repository.pending.removePending(accountId, importId);
    const [row] = await this.database
      .update(schema.transactions)
      .set({ settledByHand: true })
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          eq(schema.transactions.importId, importId),
        ),
      )
      .returning({ id: schema.transactions.id });
    return this.repository.transactions.getTransaction(required(row).id);
  }

  private async withoutDeleted(
    accountId: string,
    imported: readonly ImportedTransaction[],
  ): Promise<ImportedTransaction[]> {
    const rows = await this.database
      .select({ importId: schema.deletedImports.importId })
      .from(schema.deletedImports)
      .where(eq(schema.deletedImports.accountId, accountId));
    const deleted = new Set(rows.map((row) => row.importId));
    return imported.filter((transaction) => !deleted.has(transaction.importId));
  }

  private async importTransfers(
    accountId: string,
    transfers: readonly ImportedTransaction[],
  ): Promise<string[]> {
    const added: string[] = [];
    for (const transfer of transfers) {
      await this.repository.atOnce(async (repository) => {
        const inserted = await repository.imports.insertFromBank(accountId, [transfer]);
        for (const row of inserted) {
          added.push(row.importId);
          await repository.transfers.makeTransfer(row.id, required(transfer.transferAccountId));
        }
      });
    }
    return added;
  }

  private async importInBatches(
    accountId: string,
    transactions: readonly ImportedTransaction[],
  ): Promise<string[]> {
    const added: string[] = [];
    for (let start = 0; start < transactions.length; start += IMPORT_BATCH) {
      const batch = transactions.slice(start, start + IMPORT_BATCH);
      const inserted = await this.insertFromBank(accountId, batch);
      added.push(...inserted.map((row) => row.importId));
      await this.splitAsPlanned(arrivedPayments(batch, inserted));
    }
    return added;
  }

  private async splitAsPlanned(arrived: readonly ArrivedPayment[]): Promise<void> {
    if (arrived.length === 0) {
      return;
    }
    const planned = await this.plannedSplits(arrived);
    for (const { change, frequency } of planned) {
      const isPaidBy = (transaction: { date: string }) =>
        isPaid({ schedule: { frequency }, due: change.date, paid: [transaction.date] });
      const payment = arrived.find(
        (transaction) => transaction.recurringId === change.recurringId && isPaidBy(transaction),
      );
      const splits = payment && fitSplits(change.splits, payment.amount);
      if (!splits) {
        continue;
      }
      const earlier = await this.earlierPayments(change.recurringId, arrived);
      const isUnpaid = earlier.every((transaction) => !isPaidBy(transaction));
      if (isUnpaid) {
        await this.repository.splits.splitTransaction(
          payment.id,
          splits.map((part) => wholePart(part)),
        );
      }
    }
  }

  private plannedSplits(arrived: readonly ArrivedPayment[]) {
    const { paymentChanges, recurringTransactions } = schema;
    const recurringIds = arrived.map((transaction) => transaction.recurringId);
    return this.database
      .select({ change: paymentChanges, frequency: recurringTransactions.frequency })
      .from(paymentChanges)
      .innerJoin(recurringTransactions, eq(paymentChanges.recurringId, recurringTransactions.id))
      .where(
        and(
          inArray(paymentChanges.recurringId, recurringIds),
          sql`${paymentChanges.splits} <> '[]'::jsonb`,
        ),
      );
  }

  private earlierPayments(recurringId: string, arrived: readonly ArrivedPayment[]) {
    const { transactions } = schema;
    const arrivedIds = arrived.map((transaction) => transaction.id);
    return this.database
      .select({ date: transactions.date })
      .from(transactions)
      .where(
        and(
          ON_BOOKS,
          eq(transactions.recurringId, recurringId),
          notInArray(transactions.id, arrivedIds),
        ),
      );
  }

  private async settleByBank(
    accountId: string,
    imported: readonly ImportedTransaction[],
  ): Promise<void> {
    const { transactions } = schema;
    if (imported.length === 0) {
      return;
    }
    const importIds = imported.map((transaction) => transaction.importId);
    const byHand = await this.database
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.accountId, accountId),
          eq(transactions.settledByHand, true),
          inArray(transactions.importId, importIds),
        ),
      );
    for (const row of byHand) {
      const settled = required(
        imported.find((transaction) => transaction.importId === row.importId),
      );
      await this.settleAs(row, settled);
    }
  }

  private async settleAs(row: TransactionRow, bank: ImportedTransaction): Promise<void> {
    const { transactions } = schema;
    const amount = row.categoryId === SPLIT_CATEGORY_ID ? row.amount : bank.amount;
    await this.database
      .update(transactions)
      .set({ date: bank.date, amount, settledByHand: false })
      .where(eq(transactions.id, row.id));
    if (row.transferId === null) {
      return;
    }
    await this.database
      .update(transactions)
      .set({ date: bank.date, amount: -amount })
      .where(and(eq(transactions.id, row.transferId), eq(transactions.madeForTransfer, true)));
  }

  private async claimTransferSides(
    accountId: string,
    imported: readonly ImportedTransaction[],
  ): Promise<ImportedTransaction[]> {
    const { transactions } = schema;
    const waiting = await this.database
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), eq(transactions.madeForTransfer, true)));
    if (waiting.length === 0) {
      return [...imported];
    }
    const known = await this.knownImports(
      accountId,
      imported.map((transaction) => transaction.importId),
    );
    const { claimed, rest } = claimEach({
      arrived: imported,
      waiting,
      findMatch: (transaction, left) =>
        known.has(transaction.importId) ? undefined : closestSide(transaction, left),
    });
    for (const { transaction, row } of claimed) {
      const { importId, date, payee, bankPayee } = transaction;
      await this.database
        .update(transactions)
        .set({ source: 'bank', madeForTransfer: false, importId, date, payee, bankPayee })
        .where(eq(transactions.id, row.id));
    }
    return rest;
  }

  private async settle(
    accountId: string,
    imported: readonly ImportedTransaction[],
  ): Promise<ImportedTransaction[]> {
    const wanted = await this.withoutDeleted(accountId, imported);
    await this.settleByBank(accountId, wanted);
    return wanted;
  }

  private async addNew(
    accountId: string,
    unclaimed: readonly ImportedTransaction[],
  ): Promise<string[]> {
    const fresh = await this.repository.typedIn.claimTypedIn(accountId, unclaimed);
    return [
      ...(await this.importTransfers(
        accountId,
        fresh.filter((transaction) => hasText(transaction.transferAccountId)),
      )),
      ...(await this.importInBatches(
        accountId,
        fresh.filter((transaction) => !hasText(transaction.transferAccountId)),
      )),
    ];
  }
}
