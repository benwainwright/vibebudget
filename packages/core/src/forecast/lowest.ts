import { PENCE_PER_POUND } from '../units.ts';
import type { ForecastDay, ForecastMonth, LowestTrend } from './types.ts';

/** How many halves the run of months splits into, either side of its middle. */
const HALVES = 2;

/** The day with the least on hand, the first of any that tie. */
export const lowestOf = (days: readonly ForecastDay[]): ForecastDay | null =>
  days.reduce<ForecastDay | null>((low, day) => (low === null || day.balance < low.balance ? day : low), null);

/** The line of best fit (least squares) through the lowest on hand of two or more months in a row. */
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
    // Pennies either way are flat. Adding zero turns -0 into 0.
    perMonth: Math.round(slope / PENCE_PER_POUND) * PENCE_PER_POUND + 0,
  };
}
