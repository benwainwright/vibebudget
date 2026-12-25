import type { BudgetCategoryLine } from '@budget/core';
import { useState } from 'react';
import { usePanelCategory } from '../../budget/usePanelCategory.ts';
import { useRoutePanel } from '../../components/SlideIn/usePanelRoute.ts';

export function useMovePage() {
  const { month, budget, error, line: current } = usePanelCategory();
  const panel = useRoutePanel();
  const [given, setGiven] = useState<BudgetCategoryLine | null>(null);
  const line = given ?? current;
  const give = () => {
    setGiven(line as BudgetCategoryLine);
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
