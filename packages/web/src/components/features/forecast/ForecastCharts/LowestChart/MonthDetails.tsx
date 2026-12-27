import { formatDate, money, shortMonth } from '#src/lib/format.ts';
import { pounds } from '#src/components/features/forecast/ForecastCharts/chart-style.ts';
import { Details } from '#src/components/features/forecast/ForecastCharts/Details/Details.tsx';
import type { LowestMonth } from './useLowestChart.ts';

interface MonthDetailsProperties {
  readonly month: LowestMonth;
}

export function MonthDetails({ month }: MonthDetailsProperties) {
  return (
    <Details
      title={shortMonth(month.month)}
      rows={[
        { name: `Lowest, on ${formatDate(month.date)}`, value: money(month.balance) },
        { name: 'Set aside then', value: money(month.setAside) },
        ...(month.trend === null ? [] : [{ name: 'Trend', value: pounds(month.trend) }]),
      ]}
    />
  );
}
