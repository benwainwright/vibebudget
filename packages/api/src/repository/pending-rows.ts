import {
  RESERVED_CATEGORY_IDS,
  type IsoDate,
  type Minor,
  type PendingTransaction,
  isAnyOf,
} from '@budget/core';
import { and, eq } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import type { ImportedTransaction, PendingKey } from './shared.ts';

export const ofPayment = ({ accountId, importId }: PendingKey) =>
  and(
    eq(schema.pendingTransactions.accountId, accountId),
    eq(schema.pendingTransactions.importId, importId),
  );

export const bankDetails = ({
  date,
  amount,
  payee,
  bankPayee = null,
  memo,
  recurringId = null,
}: ImportedTransaction) => ({
  date,
  amount,
  payee,
  bankPayee,
  memo,
  recurringId,
});

export const suggestedCategory = ({
  categoryId = null,
  transferAccountId = null,
}: ImportedTransaction) => ({
  categoryId,
  transferAccountId,
});

interface PendingRowInput {
  accountId: string;
  payment: ImportedTransaction;
  chosen: PendingTransaction | undefined;
}

export function pendingRow({ accountId, payment, chosen }: PendingRowInput) {
  const { categoryId, transferAccountId } = chosen ?? suggestedCategory(payment);
  return {
    ...bankDetails(payment),
    accountId,
    importId: payment.importId,
    categoryId,
    transferAccountId,
    chosen: chosen !== undefined,
  };
}

export const isSpending = (categoryId: string | null): categoryId is string =>
  categoryId !== null && !isAnyOf(RESERVED_CATEGORY_IDS, categoryId);

export interface PendingSpending extends PendingKey {
  date: IsoDate;
  amount: Minor;
  categoryId: string;
}
