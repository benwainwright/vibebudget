import type { PendingTransaction, Split } from '@budget/core';
import type { CategoryChange } from './category-change.ts';
import { useCategorisePending, useSettlePending } from './usePendingActions.ts';
import { useCategorise, useSplit } from './useSettledActions.ts';

export function useTransactionActions() {
  const categorise = useCategorise();
  const split = useSplit();
  const categorisePending = useCategorisePending();
  const settle = useSettlePending();
  return {
    categorise: (id: string, choice: CategoryChange) => {
      categorise.mutate({ id, ...choice });
    },
    split: (id: string, splits: Split[]) => {
      split.mutate({ id, splits });
    },
    categorisePending: (payment: PendingTransaction, choice: CategoryChange) => {
      categorisePending.mutate({ payment, ...choice });
    },
    settle: settle.mutate,
  };
}

export type TransactionActions = ReturnType<typeof useTransactionActions>;
