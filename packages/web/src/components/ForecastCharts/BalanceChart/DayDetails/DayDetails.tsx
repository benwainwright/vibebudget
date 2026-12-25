import type { ForecastDay } from '@budget/core';
import { Details } from '../../Details/Details.tsx';
import { formatDate, money } from '../../../../lib/format.ts';
import { Key } from '../../Key/Key.tsx';
import { BELOW_ZERO, ON_HAND, SET_ASIDE } from '../../chart-style.ts';

interface DayDetailsProperties {
  readonly day: ForecastDay;
}

export function DayDetails({ day }: DayDetailsProperties) {
  return (
    <Details
      title={formatDate(day.date)}
      rows={[
        { name: <Key colour={day.balance < 0 ? BELOW_ZERO : ON_HAND}>On hand</Key>, value: money(day.balance) },
        { name: <Key colour={SET_ASIDE}>Set aside</Key>, value: money(day.setAside) },
      ]}
    />
  );
}
