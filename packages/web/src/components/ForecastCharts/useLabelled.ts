import { type Month, type Forecast, type IsoDate, monthRange, monthOf } from '@budget/core';
import { Grid } from 'antd';

export function useLabelled(months: readonly Month[]): Month[] {
  const room = Grid.useBreakpoint().sm === false ? 6 : 14;
  const apart = [1, 2, 3, 4, 6].find((step) => months.length / step <= room) ?? 12;
  return months.filter((month) => (Number(month.slice(5)) - 1) % apart === 0);
}

export function useLabelledDays({ from, to }: Forecast): IsoDate[] {
  return useLabelled(monthRange(monthOf(from), monthOf(to)))
    .map((month) => `${month}-01`)
    .filter((date) => date >= from);
}
