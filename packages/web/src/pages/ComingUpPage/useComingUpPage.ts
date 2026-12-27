import { useSearchParams } from 'react-router';
import { upcomingRange, type UpcomingRange, type UpcomingPreset } from '#src/lib/upcoming-range.ts';
import { useFirstRows } from '#src/components/core/FirstRows/useFirstRows.ts';
import { useUpcoming } from '#src/queries/use-queries.ts';
import { groupBy, monthOf } from '@budget/core';

const ROWS_ON_SCREEN = 20;

export function useComingUpPage() {
  const [parameters, setParameters] = useSearchParams();
  const range = upcomingRange(parameters);
  const upcoming = useUpcoming(range);
  const show = (next: UpcomingRange | { preset: UpcomingPreset }) => {
    setParameters('preset' in next ? { range: next.preset } : { from: next.from, to: next.to }, {
      replace: true,
    });
  };
  const months = useFirstRows({
    items: [...groupBy(upcoming.data ?? [], (payment) => monthOf(payment.date))],
    count: ROWS_ON_SCREEN,
    rowsIn: ([, payments]) => payments.length,
  });
  return { range, upcoming, show, months };
}
