import type { SpendingReport } from '@budget/core';
import { useState } from 'react';
import type { ActivityOf } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';
import { useReportRange } from '#src/components/features/reports/useReportRange.ts';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { findToday } from '#src/lib/find-today.ts';
import { formatDates } from '#src/lib/format.ts';
import { isAwaited } from '#src/lib/is-awaited.ts';
import { compareRanges } from '#src/lib/report-range.ts';
import { useCategories, useSpending } from '#src/queries/use-queries.ts';
import { compareSpending, type ChangeLine } from './changes.ts';

const NOTHING: SpendingReport = { months: [], rows: [], income: [] };

const NO_CATEGORIES = { groups: [], categories: [] };

const hasAny = ({ rows, income }: SpendingReport) => rows.length + income.length > 0;

const chooseShowing = (before: SpendingReport, chosen: SpendingReport) => {
  if (hasAny(before)) {
    return 'changes';
  }
  return hasAny(chosen) ? 'nothing-before' : 'nothing';
};

function useCompared() {
  const { range } = useReportRange();
  const ranges = compareRanges(range, findToday());
  const before = useSpending(ranges.before.from, ranges.before.to);
  const chosen = useSpending(ranges.chosen.from, ranges.chosen.to);
  return { ranges, before, chosen };
}

export function useChangesTable() {
  const { ranges, before, chosen } = useCompared();
  const categories = useCategories();
  const [opened, setOpened] = useState<ActivityOf | null>(null);
  const isLoading = before.isPending || chosen.isPending || isAwaited(categories);
  const reports = { before: before.data ?? NOTHING, chosen: chosen.data ?? NOTHING };
  const error = findLoadError(before, chosen);
  const open = ({ categoryId, name }: Pick<ChangeLine, 'categoryId' | 'name'>, when: keyof typeof ranges) => {
    const range = when === 'before' ? ranges.before : ranges.chosen;
    setOpened({ ...range, kind: 'spending', title: `${name}, ${formatDates(range)}`, categories: [{ id: categoryId, name }] });
  };
  const close = () => {
    setOpened(null);
  };
  return {
    error,
    isLoading,
    isOutdated: before.isPlaceholderData || chosen.isPlaceholderData,
    showing: isLoading || error ? null : chooseShowing(reports.before, reports.chosen),
    dates: { before: formatDates(ranges.before), chosen: formatDates(ranges.chosen) },
    comparison: compareSpending({ ...reports, ...(categories.data ?? NO_CATEGORIES) }),
    opened,
    open,
    close,
  };
}
