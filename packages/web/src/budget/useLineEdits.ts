import type { BudgetCategoryLine, Month } from '@budget/core';
import { notifyUndoable } from '#src/notify/notify.ts';
import { buildAskingAgain, buildAssignment, buildSnoozing, buildTargetChange, buildTargetReset } from './line-changes.ts';
import { useBudgetChange } from './useBudgetChange.ts';

export function useLineEdits(month: Month) {
  const targeting = useBudgetChange(month, buildTargetChange(month));
  return {
    assign: useBudgetChange(month, buildAssignment(month)),
    setTarget: targeting,
    deleteTarget: ({ id: categoryId, name, targetRule: rule }: Pick<BudgetCategoryLine, 'id' | 'name' | 'targetRule'>) => {
      targeting.mutate({ categoryId, rule: null });
      notifyUndoable(`Deleted the target for ${name}`, () => {
        targeting.mutate({ categoryId, rule });
      });
    },
    resetTarget: useBudgetChange(month, buildTargetReset(month)),
    snooze: useBudgetChange(month, buildSnoozing(month)),
    askAgain: useBudgetChange(month, buildAskingAgain(month)),
  };
}

export type LineEdits = ReturnType<typeof useLineEdits>;
