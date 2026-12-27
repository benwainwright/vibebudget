import { monthRange, type Forecast, type LowestTrend, type Month } from '@budget/core';
import {
  BELOW_ZERO,
  ON_HAND,
  POUND,
} from '#src/components/features/forecast/ForecastCharts/chart-style.ts';
import { scale } from '#src/components/features/forecast/ForecastCharts/scale.ts';
import { useLabelled } from '#src/components/features/forecast/ForecastCharts/useLabelled.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

const MOST_LABELS = { narrow: 5, wide: 14 };

const trendIn = (month: Month, trend: LowestTrend | null): number | null => {
  const trended = trend ? monthRange(trend.from, trend.to) : [];
  const at = trended.indexOf(month);
  return trend && at !== -1
    ? trend.start + ((trend.end - trend.start) * at) / (trended.length - 1)
    : null;
};

const lowestByMonth = ({ months, trend, funding }: Forecast) =>
  months
    .filter(({ month }) => month >= funding.trend.from)
    .map(({ month, lowest }) => ({
      ...lowest,
      month,
      trend: trendIn(month, trend),
      fill: lowest.balance < 0 ? BELOW_ZERO : ON_HAND,
    }));

export type LowestMonth = ReturnType<typeof lowestByMonth>[number];

export function useLowestChart(forecast: Forecast) {
  const mostLabels = useIsAtLeast('sm') ? MOST_LABELS.wide : MOST_LABELS.narrow;
  const months = lowestByMonth(forecast);
  const ticks = useLabelled(months.map(({ month }) => month));
  const upright = scale(
    months.flatMap((month) => [month.balance, month.trend ?? 0]),
    POUND,
  );
  return {
    months,
    ticks,
    upright,
    isEverBelow: months.some((month) => month.balance < 0),
    isLabelled: months.length <= mostLabels,
  };
}
