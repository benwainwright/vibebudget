import { SPLIT_CATEGORY_ID, isAnyOf, RESERVED_CATEGORY_IDS, type IsoDate, type Transaction } from '@budget/core';
import { and, eq } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import type { Database } from '#src/db/client.ts';
import { ON_BOOKS, type ImportedTransaction, type TransactionRow } from './shared.ts';
import type { Repository } from './repository.ts';

export interface PendingPayment {
  id: string;
  accountId: string;
  importId: string | null;
  date: IsoDate;
}

interface DropUnlistedInput {
  since: string;
  known: readonly PendingPayment[];
  listed: readonly Pick<ImportedTransaction, 'importId'>[];
}

export const toPending = (payment: ImportedTransaction): ImportedTransaction => ({
  ...payment,
  bankPayee: payment.bankPayee ?? payment.payee,
  pending: true,
});

const isSpending = (categoryId: string | null): categoryId is string => categoryId !== null && !isAnyOf(RESERVED_CATEGORY_IDS, categoryId);

const WAITING_AGAIN = {
  source: 'manual',
  importId: null,
  bankPayee: null,
  potId: null,
  recurringId: null,
  pending: false,
  paired: false,
  awaitingBank: true,
} as const;

export class PendingStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async listPending(): Promise<PendingPayment[]> {
    const { id, accountId, importId, date, pending } = schema.transactions;
    return this.database.select({ id, accountId, importId, date }).from(schema.transactions).where(eq(pending, true));
  }

  public async dropUnlisted({ since, known, listed }: DropUnlistedInput): Promise<void> {
    const importIds = new Set(listed.map((payment) => payment.importId));
    for (const { accountId, importId, date } of known) {
      if (importId !== null && date > since && !importIds.has(importId)) {
        await this.drop(accountId, importId);
      }
    }
  }

  public async drop(accountId: string, importId: string): Promise<void> {
    const { transactions } = schema;
    const [row] = await this.database
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), eq(transactions.importId, importId), eq(transactions.pending, true)));
    if (row) {
      await this.repository.runAtOnce((repository) => repository.pending.remove(row));
    }
  }

  public async settle(transactionId: string): Promise<Transaction> {
    await this.repository.transactions.getTransactionRow(transactionId);
    await this.settleWhere(eq(schema.transactions.id, transactionId));
    return this.repository.transactions.getTransaction(transactionId);
  }

  public async settleAll(accountId: string): Promise<void> {
    await this.settleWhere(eq(schema.transactions.accountId, accountId));
  }

  public async listSpentCategories(accountId: string, importId: string): Promise<string[]> {
    const { transactions, transactionSplits } = schema;
    const rows = await this.database
      .select({ whole: transactions.categoryId, part: transactionSplits.categoryId })
      .from(transactions)
      .leftJoin(transactionSplits, eq(transactionSplits.transactionId, transactions.id))
      .where(and(ON_BOOKS, eq(transactions.accountId, accountId), eq(transactions.importId, importId)));
    return rows.map((row) => row.part ?? row.whole).filter((categoryId) => isSpending(categoryId));
  }

  private async remove(row: TransactionRow): Promise<void> {
    const { transactions } = schema;
    const isTransfer = row.transferId !== null;
    await this.repository.transfers.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) {
      await this.repository.splits.breakSplitTransfers(row.id);
    }
    if (!row.paired) {
      await this.database.delete(transactions).where(eq(transactions.id, row.id));
      return;
    }
    await this.database.delete(schema.settledPayments).where(eq(schema.settledPayments.transactionId, row.id));
    await this.database
      .update(transactions)
      .set({ ...WAITING_AGAIN, ...(isTransfer && { categoryId: null, categoryByHand: false }) })
      .where(eq(transactions.id, row.id));
  }

  private async settleWhere(chosen: ReturnType<typeof eq>): Promise<void> {
    const { transactions } = schema;
    await this.database
      .update(transactions)
      .set({ pending: false, settledByHand: true })
      .where(and(chosen, eq(transactions.pending, true)));
  }
}
