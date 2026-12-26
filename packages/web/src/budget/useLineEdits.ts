import type { Minor, Month, TargetRule } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { assignByHandInBudget } from './assign-in-budget.ts';
import { changeGivenUp } from './given-up-in-budget.ts';
import { snoozeInBudget } from './snooze-in-budget.ts';
import { resetTargetInBudget, targetInBudget } from './target-in-budget.ts';
import { useBudgetChange } from './useBudgetChange.ts';

const categoryClient = client.budget[':month'].categories[':id'];

export function useLineEdits(month: Month) {
  const assign = useBudgetChange(month, {
    save: ({ categoryId: id, amount }: { categoryId: string; amount: Minor }) =>
      unwrap(categoryClient.$put({ param: { month, id }, json: { amount } })),
    show: (budget, input) => assignByHandInBudget({ budget, ...input }),
  });
  const targetChange = useBudgetChange(month, {
    save: ({ categoryId: id, rule }: { categoryId: string; rule: TargetRule | null }) =>
      unwrap(categoryClient.target.$put({ param: { month, id }, json: rule ?? { amount: null } })),
    show: (budget, input) => targetInBudget({ budget, ...input }),
  });
  const resetTarget = useBudgetChange(month, {
    save: ({ categoryId: id }: { categoryId: string; before: TargetRule }) =>
      unwrap(categoryClient.target.$delete({ param: { month, id } })),
    show: (budget, input) => resetTargetInBudget({ budget, ...input }),
  });
  const snooze = useBudgetChange(month, {
    save: ({ categoryId: id, snoozed }: { categoryId: string; snoozed: boolean }) =>
      unwrap(categoryClient.target.snooze.$put({ param: { month, id }, json: { snoozed } })),
    show: (budget, input) => snoozeInBudget({ budget, ...input }),
  });
  const askAgain = useBudgetChange(month, {
    save: ({ categoryId: id }: { categoryId: string }) => unwrap(categoryClient.target['given-up'].$delete({ param: { month, id } })),
    show: (budget, { categoryId }) => changeGivenUp({ budget, categoryId, givenUpIn: () => 0 }),
  });
  return { assign, setTarget: targetChange, resetTarget, snooze, askAgain };
}

export type LineEdits = ReturnType<typeof useLineEdits>;
