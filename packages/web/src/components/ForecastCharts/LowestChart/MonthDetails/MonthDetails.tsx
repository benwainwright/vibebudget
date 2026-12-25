import { Details } from '../../Details/Details.tsx';
import { shortMonth, formatDate, money } from '../../../../lib/format.ts';
import { pounds } from '../../chart-style.ts';

interface MonthDetailsProperties {
  readonly month: {
    readonly month: string;
    readonly trend: number | null;
    readonly fill: string;
    readonly date: string;
    readonly balance: number;
    readonly setAside: number;
  };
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
