import type { BudgetCategoryLine, Month } from '@budget/core';
import { notifyUndoable } from '#src/notify/notify.ts';
import { askingAgain, assignment, snoozing, targetChange, targetReset } from './line-changes.ts';
import { useBudgetChange } from './useBudgetChange.ts';

export function useLineEdits(month: Month) {
  const targeting = useBudgetChange(month, targetChange(month));
  return {
    assign: useBudgetChange(month, assignment(month)),
    setTarget: targeting,
    deleteTarget: ({ id: categoryId, name, targetRule: rule }: Pick<BudgetCategoryLine, 'id' | 'name' | 'targetRule'>) => {
      targeting.mutate({ categoryId, rule: null });
      notifyUndoable(`Deleted the target for ${name}`, () => {
        targeting.mutate({ categoryId, rule });
      });
    },
    resetTarget: useBudgetChange(month, targetReset(month)),
    snooze: useBudgetChange(month, snoozing(month)),
    askAgain: useBudgetChange(month, askingAgain(month)),
  };
}

export type LineEdits = ReturnType<typeof useLineEdits>;
