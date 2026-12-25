import { addMonths, currentMonth } from '@budget/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useParams } from 'react-router';
import { quietly } from '../../lib/quietly.ts';
import { queries } from '../../queries/queries.ts';
import { useBudget } from '../../queries/use-queries.ts';
import { useBudgetView } from './useBudgetView.ts';

export function useBudgetPage() {
  const { month = currentMonth() } = useParams();
  const budget = useBudget(month);
  const queryClient = useQueryClient();
  useEffect(() => {
    for (const nearby of [addMonths(month, -1), addMonths(month, 1)]) {
      void quietly(queryClient.query(queries.budget(nearby)));
    }
  }, [month, queryClient]);
  const view = useBudgetView(budget.data?.groups ?? []);
  return { month, budget, view };
}
