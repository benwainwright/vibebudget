import { getValue } from '@budget/core';
import { useState } from 'react';
import { buildChosenAvailableReset, buildChosenOverfundedReset } from '#src/budget/reset-changes.ts';
import { useBudgetChange } from '#src/budget/useBudgetChange.ts';
import { buildChosenConfirmations, type ChosenReset } from './chosen-confirmations.ts';
import type { SummaryResetsProperties } from './SummaryResets.tsx';

export function useSummaryResets({ month, categories, overfunded }: SummaryResetsProperties) {
  const resets = {
    overfunded: useBudgetChange(month, buildChosenOverfundedReset(month)),
    available: useBudgetChange(month, buildChosenAvailableReset(month)),
  };
  const [confirming, setConfirming] = useState<ChosenReset | null>(null);
  const chosen = confirming ?? 'overfunded';
  return {
    canResetOverfunded: overfunded !== null && overfunded > 0,
    canResetAvailable: categories.some(({ available }) => available !== 0),
    isConfirming: confirming !== null,
    setConfirming,
    confirmation: getValue(buildChosenConfirmations({ categories, overfunded }), chosen),
    confirm: () => {
      getValue(resets, chosen).mutate(categories.map(({ id }) => id));
    },
  };
}
