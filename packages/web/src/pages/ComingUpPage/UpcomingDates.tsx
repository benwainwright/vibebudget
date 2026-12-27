import { toIsoDate } from '@budget/core';
import { ExplainedDates } from '#src/components/core/ExplainedDates/ExplainedDates.tsx';
import { RangePicker } from '#src/components/core/RangePicker/RangePicker.tsx';
import { lastUpcomingDay, UPCOMING_PRESETS } from '#src/lib/upcoming-range.ts';
import type { useComingUpPage } from './useComingUpPage.ts';

type UpcomingDatesProperties = Readonly<Pick<ReturnType<typeof useComingUpPage>, 'range' | 'show'>>;

export function UpcomingDates({ range, show }: UpcomingDatesProperties) {
  const today = toIsoDate(new Date());
  return (
    <ExplainedDates
      dates={
        <RangePicker
          range={range}
          presets={UPCOMING_PRESETS}
          onChange={show}
          first={today}
          last={lastUpcomingDay(today)}
        />
      }
    >
      Changing a payment here changes just that one. Later ones stay as scheduled. To change every
      one, or to add another, open Scheduled.
    </ExplainedDates>
  );
}
