import {
  addDays,
  groupBy,
  sum,
  type Forecast,
  type ForecastEvent,
  type IsoDate,
} from '@budget/core';
import { useLabelledDays } from '#src/components/features/forecast/ForecastCharts/useLabelled.ts';

export type Paid = ForecastEvent & { age: number };

export interface AgeDay {
  date: IsoDate;
  time: number;
  paid: Paid[];
  age: number;
  average: number;
}

export const AVERAGED_DAYS = 30;

const isPaid = (event: ForecastEvent): event is Paid => event.age !== null;

const averageAge = (paid: readonly Paid[]) =>
  sum(paid.map(({ age, amount }) => age * amount)) / sum(paid.map(({ amount }) => amount));

const agesByDay = (events: readonly ForecastEvent[]): AgeDay[] => {
  const paid = events.filter((event) => isPaid(event));
  return Array.from(
    groupBy(paid, (event) => event.date),
    ([date, payments]) => {
      const since = addDays(date, 1 - AVERAGED_DAYS);
      const recent = paid.filter((event) => event.date >= since && event.date <= date);
      return {
        date,
        time: Date.parse(date),
        paid: payments,
        age: averageAge(payments),
        average: averageAge(recent),
      };
    },
  );
};

export function useAgeChart(forecast: Forecast) {
  const ticks = useLabelledDays(forecast).map((date) => Date.parse(date));
  return {
    ticks,
    ages: agesByDay(forecast.events),
    domain: [Date.parse(forecast.from), Date.parse(forecast.to)],
  };
}
