import { INCOME_CATEGORY_ID } from '@budget/core';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { isBooked, isCardPayment, isPending, isPotMove, isStuckPending, toBookedTransaction, toTransaction } from './mapping.ts';
import type { MonzoTransaction } from './types.ts';

export interface PotPayments {
  settled: ImportedTransaction[];
  pending: ImportedTransaction[];
  others: ImportedTransaction[];
}

interface PotPaymentsInInput {
  transactions: readonly MonzoTransaction[];
  potId: string;
  stuckBefore: number;
}

export function buildPotPaymentsIn({ transactions, potId, stuckBefore }: PotPaymentsInInput): PotPayments {
  const cards = transactions.filter((transaction) => isCardPayment(transaction));
  const settled = cards.filter((transaction) => isBooked(transaction) || isStuckPending(transaction, stuckBefore));
  const pending = cards.filter((transaction) => isPending(transaction) && transaction.amount !== 0 && !settled.includes(transaction));
  const others = listOthersIn(transactions).filter((transaction) => isBooked(transaction));
  return {
    settled: settled.map((transaction) => ({ ...toBookedTransaction(transaction), potId })),
    pending: pending.map((transaction) => ({ ...toTransaction(transaction), potId })),
    others: others.map((transaction) => ({
      ...toTransaction(transaction),
      potId,
      ...(transaction.amount > 0 && { categoryId: INCOME_CATEGORY_ID }),
    })),
  };
}

export const listOthersIn = (transactions: readonly MonzoTransaction[]): MonzoTransaction[] =>
  transactions.filter((transaction) => !isCardPayment(transaction) && !isPotMove(transaction));
