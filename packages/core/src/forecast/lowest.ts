import { required } from '#src/lookup.ts';
import { sum } from '#src/money.ts';
import { PENCE_PER_POUND } from '#src/units.ts';
import type { ForecastDay, ForecastMonth, LowestTrend } from './types.ts';

const HALVES = 2;

export function lowestOf(days: readonly ForecastDay[]): ForecastDay | null {
  let lowest: ForecastDay | null = null;
  for (const day of days) {
    if (lowest === null || day.balance < lowest.balance) {
      lowest = day;
    }
  }
  return lowest;
}

export function trendOf(months: readonly Pick<ForecastMonth, 'month' | 'lowest'>[]): LowestTrend {
  const middle = (months.length - 1) / HALVES;
  const points = months.map(({ lowest }, index) => ({
    fromMiddle: index - middle,
    balance: lowest.balance,
  }));
  const mean = sum(points.map(({ balance }) => balance)) / months.length;
  const spread = sum(points.map(({ fromMiddle }) => fromMiddle * fromMiddle));
  const slope =
    sum(points.map(({ fromMiddle, balance }) => fromMiddle * (balance - mean))) / spread;
  return {
    from: required(months[0]).month,
    to: required(months.at(-1)).month,
    start: Math.round(mean - slope * middle),
    end: Math.round(mean + slope * middle),

    perMonth: Math.round(slope / PENCE_PER_POUND) * PENCE_PER_POUND + 0,
  };
}
