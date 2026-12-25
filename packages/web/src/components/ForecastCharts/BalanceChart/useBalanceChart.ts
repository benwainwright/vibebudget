import { useLabelledDays } from '../useLabelled.ts';
import { type BalanceChartProperties } from './BalanceChart.tsx';

export function useBalanceChart({ forecast }: BalanceChartProperties) {
  const ticks = useLabelledDays(forecast);
  const balances = forecast.days.map((day) => day.balance);
  const [top, bottom] = [Math.max(...balances), Math.min(...balances)];
  const zero = top <= 0 ? 0 : bottom >= 0 ? 1 : top / (top - bottom);
  return { ticks, balances, top, bottom, zero };
}
