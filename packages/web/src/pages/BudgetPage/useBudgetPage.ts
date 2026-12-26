import { currentMonth } from '@budget/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useParams } from 'react-router';
import { fetchMonthsNear } from '#src/queries/months-near.ts';
import { useBudget } from '#src/queries/use-queries.ts';
import { useBudgetView } from './useBudgetView.ts';

export function useBudgetPage() {
  const { month = currentMonth() } = useParams();
  const budget = useBudget(month);
  const queryClient = useQueryClient();
  useEffect(() => {
    void fetchMonthsNear(queryClient, month);
  }, [month, queryClient]);
  const view = useBudgetView(budget.data?.groups ?? []);
  return { month, budget, view };
}
