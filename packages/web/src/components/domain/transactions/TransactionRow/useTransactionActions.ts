import type { Split } from '@budget/core';
import type { CategoryChange } from './category-change.ts';
import { useCategorise, useSettle, useSplit } from './useRowChanges.ts';

export function useTransactionActions() {
  const categorise = useCategorise();
  const split = useSplit();
  const settle = useSettle();
  return {
    categorise: (id: string, choice: CategoryChange) => {
      categorise.mutate({ id, ...choice });
    },
    split: (id: string, splits: Split[]) => {
      split.mutate({ id, splits });
    },
    settle: settle.mutate,
  };
}

export type TransactionActions = ReturnType<typeof useTransactionActions>;
