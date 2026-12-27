import { ExplainedDates } from '#src/components/core/ExplainedDates/ExplainedDates.tsx';
import { RangePicker } from '#src/components/core/RangePicker/RangePicker.tsx';
import { FORECAST_PRESETS, lastForecastDay } from '#src/lib/forecast-range.ts';
import { toIsoDate } from '@budget/core';
import type { useForecastReport } from './useForecastReport.ts';

type ForecastDatesProperties = Readonly<
  Pick<ReturnType<typeof useForecastReport>, 'range' | 'show'>
>;

export function ForecastDates({ range, show }: ForecastDatesProperties) {
  return (
    <ExplainedDates
      dates={
        <RangePicker
          range={range}
          presets={FORECAST_PRESETS}
          onChange={show}
          first={toIsoDate(new Date())}
          last={lastForecastDay()}
        />
      }
    >
      What you’d have on hand each day if every scheduled payment in and out happens on time, auto
      budget runs when each income comes in and on the 1st of each month, and each target spends as
      much as it has by the day it’s due. Longer targets put away their share each month, which
      counts as spent, so the target itself falling due isn’t listed.
    </ExplainedDates>
  );
}
