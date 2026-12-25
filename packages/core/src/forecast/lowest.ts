import { PENCE_PER_POUND } from '../units.ts';
import type { ForecastDay, ForecastMonth, LowestTrend } from './types.ts';

const HALVES = 2;

export const lowestOf = (days: readonly ForecastDay[]): ForecastDay | null =>
  days.reduce<ForecastDay | null>((low, day) => (low === null || day.balance < low.balance ? day : low), null);

export function trendOf(months: readonly Pick<ForecastMonth, 'month' | 'lowest'>[]): LowestTrend {
  const lastIndex = months.length - 1;
  const middle = lastIndex / HALVES;
  const mean = months.reduce((total, { lowest }) => total + lowest.balance, 0) / months.length;
  const spread = months.reduce((total, _, index) => total + (index - middle) * (index - middle), 0);
  const slope = months.reduce((total, { lowest }, index) => total + (index - middle) * (lowest.balance - mean), 0) / spread;
  return {
    from: (months[0] as ForecastMonth).month,
    to: (months.at(-1) as ForecastMonth).month,
    start: Math.round(mean - slope * middle),
    end: Math.round(mean + slope * middle),
    perMonth: Math.round(slope / PENCE_PER_POUND) * PENCE_PER_POUND + 0,
  };
}
