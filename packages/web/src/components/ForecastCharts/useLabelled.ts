import { monthNumberOf, monthOf, monthRange, type Forecast, type IsoDate, type Month } from '@budget/core';
import { Grid } from 'antd';

const ROOM = { narrow: 6, wide: 14 };
const MONTHS_IN_YEAR = 12;
const MONTHS_APART = Array.from({ length: MONTHS_IN_YEAR }, (_item, index) => index + 1).filter(
  (step) => step < MONTHS_IN_YEAR && MONTHS_IN_YEAR % step === 0,
);

export function useLabelled(months: readonly Month[]): Month[] {
  const room = Grid.useBreakpoint().sm === false ? ROOM.narrow : ROOM.wide;
  const apart = MONTHS_APART.find((step) => months.length / step <= room) ?? MONTHS_IN_YEAR;
  return months.filter((month) => (monthNumberOf(month) - 1) % apart === 0);
}

export function useLabelledDays({ from, to }: Forecast): IsoDate[] {
  return useLabelled(monthRange(monthOf(from), monthOf(to)))
    .map((month) => `${month}-01`)
    .filter((date) => date >= from);
}
