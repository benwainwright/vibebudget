import type { ForecastDay } from '@budget/core';
import { Details } from '#src/components/features/forecast/ForecastCharts/Details/Details.tsx';
import { formatDate, money } from '#src/lib/format.ts';
import {
  BELOW_ZERO,
  ON_HAND,
  SET_ASIDE,
} from '#src/components/features/forecast/ForecastCharts/chart-style.ts';

interface DayDetailsProperties {
  readonly day: ForecastDay;
}

export function DayDetails({ day }: DayDetailsProperties) {
  return (
    <Details
      title={formatDate(day.date)}
      rows={[
        {
          name: 'On hand',
          colour: day.balance < 0 ? BELOW_ZERO : ON_HAND,
          value: money(day.balance),
        },
        { name: 'Set aside', colour: SET_ASIDE, value: money(day.setAside) },
      ]}
    />
  );
}
