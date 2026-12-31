import { Details } from '#src/components/features/forecast/ForecastCharts/Details/Details.tsx';
import { formatDate, formatDays } from '#src/lib/format.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { AVERAGED_DAYS, type AgeDay } from './useAgeChart.ts';

const MOST_PAYMENTS = 6;

interface DayDetailsProperties {
  readonly day: AgeDay;
}

export function DayDetails({ day }: DayDetailsProperties) {
  const { date, age, paid, average } = day;
  return (
    <Details
      title={`${formatDate(date)}: ${formatDays(Math.round(age))} old`}
      rows={paid.slice(0, MOST_PAYMENTS).map((event) => ({ name: event.name, value: formatDays(event.age) }))}
    >
      {paid.length > MOST_PAYMENTS && <Muted small>and {paid.length - MOST_PAYMENTS} more</Muted>}
      <Muted small>
        Average over {AVERAGED_DAYS} days: {formatDays(Math.round(average))}
      </Muted>
    </Details>
  );
}
