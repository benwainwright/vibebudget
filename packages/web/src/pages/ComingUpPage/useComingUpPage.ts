import { useSearchParams } from 'react-router';
import { upcomingRange, type UpcomingRange, type UpcomingPreset, rangeProblem } from '#src/lib/upcoming-range.ts';
import { useState } from 'react';
import { useFirstRows } from '#src/components/FirstRows/useFirstRows.ts';
import { useUpcoming } from '#src/queries/use-queries.ts';
import { toIsoDate, groupBy, monthOf } from '@budget/core';

const ROWS_ON_SCREEN = 20;

export function useComingUpPage() {
  const [parameters, setParameters] = useSearchParams();
  const range = upcomingRange(parameters);
  const [draft, setDraft] = useState<UpcomingRange | null>(null);
  const shown = draft ?? range;
  const upcoming = useUpcoming(range);
  const pickPreset = (preset: UpcomingPreset) => {
    setDraft(null);
    setParameters({ range: preset }, { replace: true });
  };
  const pickDates = (change: Partial<UpcomingRange>) => {
    const { from, to } = { ...shown, ...change };
    if (rangeProblem({ from, to }, toIsoDate(new Date())) !== null) {
      setDraft({ from, to });
      return;
    }
    setDraft(null);
    setParameters({ from, to }, { replace: true });
  };
  const months = useFirstRows({
    items: [...groupBy(upcoming.data ?? [], (payment) => monthOf(payment.date))],
    count: ROWS_ON_SCREEN,
    rowsIn: ([, payments]) => payments.length,
  });
  return { range, draft, shown, upcoming, pickPreset, pickDates, months };
}
