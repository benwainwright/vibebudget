import type { BudgetMonth, Month } from '@budget/core';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

export interface BudgetChange<Input> {
  readonly save: (input: Input) => Promise<unknown>;
  readonly show: (budget: BudgetMonth, input: Input) => BudgetMonth;
  readonly alsoAffects?: string[][];
}

export function useBudgetChange<Input>(month: Month, { save, show, alsoAffects = [] }: BudgetChange<Input>) {
  return useOptimistic({
    mutationFn: save,
    affects: [['budget'], ...alsoAffects],
    update: (queryClient, input) => queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && show(budget, input)),
  });
}
