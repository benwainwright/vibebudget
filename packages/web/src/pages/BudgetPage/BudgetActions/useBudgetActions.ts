import { currentMonth, type Month, valueFor } from '@budget/core';
import { useState } from 'react';
import { useAutoBudget, useRebudget } from '../../../auto-budget/useAutoBudget.ts';
import { useBudgetChange } from '../../../budget/useBudgetChange.ts';
import { type Confirming, confirmations } from './confirmations.ts';
import { assignedReset, availableReset } from './reset-changes.ts';

export function useBudgetActions(month: Month) {
  const auto = useAutoBudget();
  const rebudget = useRebudget();
  const resetAssigned = useBudgetChange(month, assignedReset(month));
  const resetAvailable = useBudgetChange(month, availableReset(month));
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const chosen = confirming ?? 'rebudget';
  const actions: Record<Confirming, () => void> = {
    rebudget: () => {
      rebudget.mutate(currentMonth());
    },
    assigned: resetAssigned.mutate,
    available: resetAvailable.mutate,
  };
  return {
    auto,
    rebudget,
    isConfirming: confirming !== null,
    setConfirming,
    confirmation: valueFor(confirmations(month), chosen),
    confirm: () => {
      valueFor(actions, chosen)();
    },
  };
}
