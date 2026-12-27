import type { ImportedTransaction } from '#src/repository/shared.ts';
import { isBooked, isPending, isStuckPending, mapTransaction } from './mapping.ts';
import type { MonzoTransaction } from './types.ts';

export interface PotPayments {
  settled: ImportedTransaction[];
  pending: ImportedTransaction[];
}

interface PotPaymentsInInput {
  cards: readonly MonzoTransaction[];
  potId: string;
  stuckBefore: number;
}

export function potPaymentsIn({ cards, potId, stuckBefore }: PotPaymentsInInput): PotPayments {
  const read = (transaction: MonzoTransaction) => ({ ...mapTransaction(transaction), potId });
  const settled = cards.filter(
    (transaction) => isBooked(transaction) || isStuckPending(transaction, stuckBefore),
  );
  const pending = cards.filter(
    (transaction) =>
      isPending(transaction) && transaction.amount !== 0 && !settled.includes(transaction),
  );
  return {
    settled: settled.map((transaction) => read(transaction)),
    pending: pending.map((transaction) => read(transaction)),
  };
}
