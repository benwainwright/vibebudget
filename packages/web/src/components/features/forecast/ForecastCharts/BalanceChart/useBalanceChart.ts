import type { Forecast } from '@budget/core';
import {
  BELOW_ZERO,
  ON_HAND,
  POUND,
} from '#src/components/features/forecast/ForecastCharts/chart-style.ts';
import { scale } from '#src/components/features/forecast/ForecastCharts/scale.ts';
import { useLabelledDays } from '#src/components/features/forecast/ForecastCharts/useLabelled.ts';

export const GRADIENT_ID = 'on-hand-line';

interface Range {
  top: number;
  bottom: number;
}

const colourOf = ({ top, bottom }: Range) => {
  if (bottom >= 0) {
    return ON_HAND;
  }
  return top <= 0 ? BELOW_ZERO : `url(#${GRADIENT_ID})`;
};

const zeroOf = ({ top, bottom }: Range) => (top <= 0 ? 0 : Math.min(1, top / (top - bottom)));

export function useBalanceChart(forecast: Forecast) {
  const ticks = useLabelledDays(forecast);
  const balances = forecast.days.map((day) => day.balance);
  const range = { top: Math.max(...balances), bottom: Math.min(...balances) };
  const upright = scale([...balances, ...forecast.days.map((day) => day.setAside)], POUND);
  return {
    ticks,
    upright,
    isEverBelow: range.bottom < 0,
    zero: zeroOf(range),
    colour: colourOf(range),
  };
}
