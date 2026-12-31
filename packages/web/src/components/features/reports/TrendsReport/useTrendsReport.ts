import { getCurrentMonth } from '@budget/core';
import { useEffect } from 'react';
import { useReportRange } from '#src/components/features/reports/useReportRange.ts';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { runQuietly } from '#src/lib/quietly.ts';
import { useBalances, useSpending } from '#src/queries/use-queries.ts';
import { loadTrendCharts } from './load-trend-charts.ts';
import { listFlows, listStartedMonths, listWorth } from './trends.ts';

const NOTHING = { months: [], rows: [], income: [], accounts: [] };

export function useTrendsReport() {
  const { range } = useReportRange();
  const spending = useSpending(range.from, range.to);
  const balances = useBalances(range.from, range.to);
  useEffect(() => {
    void runQuietly(loadTrendCharts());
  }, []);
  const current = getCurrentMonth();
  const spent = spending.data ?? NOTHING;
  const held = balances.data ?? NOTHING;
  const isLoading = spending.isPending || balances.isPending;
  return {
    error: findLoadError(spending, balances),
    isLoading,
    isOutdated: spending.isPlaceholderData || balances.isPlaceholderData,
    isAny: !isLoading && spent.rows.length + spent.income.length + held.accounts.length > 0,
    flows: listFlows(spent, current),
    worth: listWorth(held, current),
    months: listStartedMonths(held.months, current),
    accounts: held.accounts,
  };
}
