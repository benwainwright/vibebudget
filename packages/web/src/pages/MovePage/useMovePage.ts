import { requirePresent } from '@budget/core';
import type { BudgetCategoryLine } from '@budget/core';
import { useState } from 'react';
import { usePanelCategory } from '#src/budget/usePanelCategory.ts';
import { useRoutePanel } from '#src/components/core/SlideIn/usePanelRoute.ts';

export function useMovePage() {
  const { month, budget, error, line: current } = usePanelCategory();
  const panel = useRoutePanel();
  const [given, setGiven] = useState<BudgetCategoryLine | null>(null);
  const line = given ?? current;
  const give = () => {
    setGiven(requirePresent(line));
    panel.onClose();
  };
  return {
    panel,
    error,
    isLoading: !budget,
    found: !error && budget && line ? { month, budget, line } : null,
    isGiven: given !== null,
    give,
  };
}
