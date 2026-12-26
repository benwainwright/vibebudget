import type { Month } from '@budget/core';
import { askingAgain, assignment, snoozing, targetChange, targetReset } from './line-changes.ts';
import { useBudgetChange } from './useBudgetChange.ts';

export function useLineEdits(month: Month) {
  return {
    assign: useBudgetChange(month, assignment(month)),
    setTarget: useBudgetChange(month, targetChange(month)),
    resetTarget: useBudgetChange(month, targetReset(month)),
    snooze: useBudgetChange(month, snoozing(month)),
    askAgain: useBudgetChange(month, askingAgain(month)),
  };
}

export type LineEdits = ReturnType<typeof useLineEdits>;
