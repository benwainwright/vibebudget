import type { BudgetCategoryLine, Month } from '@budget/core';
import { useNavigate } from 'react-router';
import { usePanelState } from '#src/components/core/SlideIn/usePanelRoute.ts';

export function useAvailableCell({ id, available }: BudgetCategoryLine, month: Month) {
  const navigate = useNavigate();
  const panelState = usePanelState();
  const moveMoney = () => {
    void navigate(`/${available < 0 ? 'cover' : 'move'}/${id}?month=${month}`, {
      state: panelState,
    });
  };
  return { moveMoney };
}
