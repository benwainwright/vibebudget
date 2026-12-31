import { formatDate, formatMoneyAmount, formatShortMonth } from '#src/lib/format.ts';
import { formatPounds } from '#src/components/features/forecast/ForecastCharts/chart-style.ts';
import { Details } from '#src/components/features/forecast/ForecastCharts/Details/Details.tsx';
import type { LowestMonth } from './useLowestChart.ts';

interface MonthDetailsProperties {
  readonly month: LowestMonth;
}

export function MonthDetails({ month }: MonthDetailsProperties) {
  return (
    <Details
      title={formatShortMonth(month.month)}
      rows={[
        { name: `Lowest, on ${formatDate(month.date)}`, value: formatMoneyAmount(month.balance) },
        { name: 'Set aside then', value: formatMoneyAmount(month.setAside) },
        ...(month.trend === null ? [] : [{ name: 'Trend', value: formatPounds(month.trend) }]),
      ]}
    />
  );
}
