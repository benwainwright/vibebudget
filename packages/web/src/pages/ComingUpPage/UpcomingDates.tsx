import { findToday } from '#src/lib/find-today.ts';
import { ExplainedDates } from '#src/components/core/ExplainedDates/ExplainedDates.tsx';
import { RangePicker } from '#src/components/core/RangePicker/RangePicker.tsx';
import { getLastUpcomingDay, UPCOMING_PRESETS } from '#src/lib/upcoming-range.ts';
import type { useComingUpPage } from './useComingUpPage.ts';

type UpcomingDatesProperties = Readonly<Pick<ReturnType<typeof useComingUpPage>, 'range' | 'show'>>;

export function UpcomingDates({ range, show }: UpcomingDatesProperties) {
  const today = findToday();
  return (
    <ExplainedDates
      dates={<RangePicker range={range} presets={UPCOMING_PRESETS} onChange={show} first={today} last={getLastUpcomingDay(today)} />}
    >
      Changing a payment here changes just that one. Later ones stay as scheduled. To change every one, or to add another, go to Scheduled
      payments.
    </ExplainedDates>
  );
}
