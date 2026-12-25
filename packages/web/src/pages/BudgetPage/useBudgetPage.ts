import { addMonths, currentMonth } from '@budget/core';
import { useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useEffect } from 'react';
import { useParams } from 'react-router';
import { quietly } from '#src/lib/quietly.ts';
import { queries } from '#src/queries/queries.ts';
import { useBudget } from '#src/queries/use-queries.ts';
import { useBudgetView } from './useBudgetView.ts';

export function useBudgetPage() {
  const { month = currentMonth() } = useParams();
  const shownMonth = useDeferredValue(month);
  const heading = useBudget(month);
  const budget = useBudget(shownMonth);
  const queryClient = useQueryClient();
  useEffect(() => {
    for (const nearby of [addMonths(month, -1), addMonths(month, 1)]) {
      void quietly(queryClient.query(queries.budget(nearby)));
    }
  }, [month, queryClient]);
  const view = useBudgetView(budget.data?.groups ?? []);
  return { month, heading, shownMonth, budget, view };
}
