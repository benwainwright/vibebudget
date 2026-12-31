import { getCurrentMonth, type Month, getValue } from '@budget/core';
import { useState } from 'react';
import { useAutoBudget, useRebudget } from '#src/auto-budget/useAutoBudget.ts';
import { buildAssignedReset, buildAvailableReset } from '#src/budget/reset-changes.ts';
import { useBudgetChange } from '#src/budget/useBudgetChange.ts';
import { type Confirming, buildConfirmations } from './confirmations.ts';

export function useBudgetActions(month: Month) {
  const auto = useAutoBudget();
  const rebudget = useRebudget();
  const resetAssigned = useBudgetChange(month, buildAssignedReset(month));
  const resetAvailable = useBudgetChange(month, buildAvailableReset(month));
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const chosen = confirming ?? 'rebudget';
  const actions: Record<Confirming, () => void> = {
    rebudget: () => {
      rebudget.mutate(getCurrentMonth());
    },
    assigned: resetAssigned.mutate,
    available: resetAvailable.mutate,
  };
  return {
    auto,
    rebudget,
    isConfirming: confirming !== null,
    setConfirming,
    confirmation: getValue(buildConfirmations(month), chosen),
    confirm: () => {
      getValue(actions, chosen)();
    },
  };
}
