import { currentMonth } from '@budget/core';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useParams } from 'react-router';
import { fetchMonthsNear } from '#src/queries/months-near.ts';
import { queries } from '#src/queries/queries.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { useBudgetView } from './useBudgetView.ts';

export function useBudgetPage() {
  const { month = currentMonth() } = useParams();
  const budget = useQuery({ ...queries.budget(month), placeholderData: keepPreviousData });
  const queryClient = useQueryClient();
  useEffect(() => {
    void fetchMonthsNear(queryClient, month);
  }, [month, queryClient]);
  const view = useBudgetView(budget.data?.groups ?? []);
  return {
    isRoomy: useIsAtLeast('xl'),
    month,
    shownMonth: budget.data?.month ?? month,
    budget,
    view,
  };
}
