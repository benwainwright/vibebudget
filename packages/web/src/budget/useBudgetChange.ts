import type { BudgetMonth, Month } from '@budget/core';
import { type OptimisticOptions, useOptimistic } from '#src/queries/useOptimistic.ts';

export interface BudgetChange<Input> {
  readonly save: (input: Input) => Promise<unknown>;
  readonly show: (budget: BudgetMonth, input: Input) => BudgetMonth;
  readonly alsoAffects?: string[][];
  readonly kept?: OptimisticOptions<Input, unknown>['kept'];
}

export function useBudgetChange<Input>(
  month: Month,
  { save, show, alsoAffects = [], kept }: BudgetChange<Input>,
) {
  return useOptimistic({
    mutationFn: save,
    ...(kept && { kept }),
    affects: [['budget'], ...alsoAffects],
    update: (queryClient, input) =>
      queryClient.setQueryData<BudgetMonth>(
        ['budget', month],
        (budget) => budget && show(budget, input),
      ),
  });
}
