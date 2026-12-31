import { fitSplits, hasText, requirePresent, SPLIT_CATEGORY_ID, type Minor } from '@budget/core';
import { and, eq, inArray, or } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import type { Database } from '#src/db/client.ts';
import type { ImportedTransaction, TransactionRow } from './shared.ts';
import type { Repository } from './repository.ts';

const getBankName = ({ payee, bankPayee }: Pick<ImportedTransaction, 'payee' | 'bankPayee'>): string => bankPayee ?? payee;

const isRenamed = (row: TransactionRow, bank: ImportedTransaction): boolean =>
  row.bankPayee !== null && row.bankPayee !== getBankName(bank);

const isStillPending = ({ pending = false }: ImportedTransaction): boolean => pending;

const isStillUnsettled = ({ unsettled = false }: ImportedTransaction): boolean => unsettled;

const hasChanged = (row: TransactionRow, bank: ImportedTransaction): boolean => row.amount !== bank.amount || isRenamed(row, bank);

function isNews(row: TransactionRow, bank: ImportedTransaction): boolean {
  if (isStillPending(bank)) {
    return row.pending && hasChanged(row, bank);
  }
  return !(row.unsettled && isStillUnsettled(bank)) || hasChanged(row, bank);
}

const isCategoryKept = ({ categoryByHand, categoryId, transferId }: TransactionRow): boolean =>
  categoryByHand || categoryId === SPLIT_CATEGORY_ID || transferId !== null;

const pickDetailsFrom = (row: TransactionRow, bank: ImportedTransaction) => ({
  bankPayee: getBankName(bank),
  ...(row.payee === row.bankPayee && { payee: bank.payee }),
  ...(!row.memoByHand && { memo: bank.memo }),
});

export class BankUpdatesStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async updateKnown(accountId: string, imported: readonly ImportedTransaction[]): Promise<void> {
    const { transactions } = schema;
    if (imported.length === 0) {
      return;
    }
    const byImportId = new Map(imported.map((transaction) => [transaction.importId, transaction]));
    const matchRows = (listed: readonly ImportedTransaction[]) =>
      inArray(
        transactions.importId,
        listed.map(({ importId }) => importId),
      );
    const unsettledRows = or(
      eq(transactions.pending, true),
      eq(transactions.settledByHand, true),
      eq(transactions.unsettled, true),
      matchRows(imported.filter((transaction) => isStillUnsettled(transaction))),
    );
    const listedRows = matchRows(imported);
    const unsettled = await this.database
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), unsettledRows, listedRows));
    for (const row of unsettled) {
      const bank = requirePresent(byImportId.get(requirePresent(row.importId)));
      if (isNews(row, bank)) {
        await this.repository.runAtOnce(({ bankUpdates }) => bankUpdates.update(row, bank));
      }
    }
  }

  private async update(row: TransactionRow, bank: ImportedTransaction): Promise<void> {
    const { transactions } = schema;
    const { amount, date } = bank;
    const isNewName = isRenamed(row, bank);
    await this.database
      .update(transactions)
      .set({
        date,
        amount,
        pending: isStillPending(bank),
        unsettled: isStillUnsettled(bank),
        settledByHand: false,
        ...(isNewName && pickDetailsFrom(row, bank)),
      })
      .where(eq(transactions.id, row.id));
    if (row.categoryId === SPLIT_CATEGORY_ID && row.amount !== amount) {
      await this.refitSplits(row.id, amount);
    }
    if (row.transferId !== null) {
      await this.database
        .update(transactions)
        .set({ date, amount: -amount })
        .where(and(eq(transactions.id, row.transferId), eq(transactions.madeForTransfer, true)));
    }
    if (isNewName) {
      await this.automateAgain(row, bank);
    }
    await this.repository.typedIn.pairIfSure(row.id, getBankName(bank));
  }

  private async automateAgain(row: TransactionRow, bank: ImportedTransaction): Promise<void> {
    const { categoryId = null, transferAccountId = null } = bank;
    const recurringId = row.recurringId ?? bank.recurringId ?? null;
    if (isCategoryKept(row)) {
      await this.repository.rules.saveLinks([{ id: row.id, categoryId: row.categoryId, recurringId }]);
      return;
    }
    await this.repository.rules.saveLinks([{ id: row.id, categoryId, recurringId, transferAccountId }]);
    if (hasText(recurringId) && recurringId !== row.recurringId) {
      await this.repository.imports.splitAsPlanned([{ id: row.id, recurringId, date: bank.date, amount: bank.amount }]);
    }
  }

  private async refitSplits(transactionId: string, amount: Minor): Promise<void> {
    const { splits } = await this.repository.transactions.getTransaction(transactionId);
    await this.repository.splits.splitTransaction(transactionId, fitSplits(splits, amount) ?? []);
  }
}
