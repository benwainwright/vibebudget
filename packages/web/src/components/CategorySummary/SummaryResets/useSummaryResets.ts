import { valueFor } from '@budget/core';
import { useState } from 'react';
import { chosenAvailableReset, chosenOverfundedReset } from '#src/budget/reset-changes.ts';
import { useBudgetChange } from '#src/budget/useBudgetChange.ts';
import { chosenConfirmations, type ChosenReset } from './chosen-confirmations.ts';
import type { SummaryResetsProperties } from './SummaryResets.tsx';

export function useSummaryResets({ month, categories, overfunded }: SummaryResetsProperties) {
  const resets = {
    overfunded: useBudgetChange(month, chosenOverfundedReset(month)),
    available: useBudgetChange(month, chosenAvailableReset(month)),
  };
  const [confirming, setConfirming] = useState<ChosenReset | null>(null);
  const chosen = confirming ?? 'overfunded';
  return {
    canResetOverfunded: overfunded !== null && overfunded > 0,
    canResetAvailable: categories.some(({ available }) => available !== 0),
    isConfirming: confirming !== null,
    setConfirming,
    confirmation: valueFor(chosenConfirmations({ categories, overfunded }), chosen),
    confirm: () => {
      valueFor(resets, chosen).mutate(categories.map(({ id }) => id));
    },
  };
}
