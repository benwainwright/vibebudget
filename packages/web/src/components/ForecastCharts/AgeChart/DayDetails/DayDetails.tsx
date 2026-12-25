import { Details } from '../../Details/Details.tsx';
import { formatDate, days } from '../../../../lib/format.ts';
import { Muted } from '../../../Muted/Muted.tsx';
import { AVERAGED_DAYS, type Paid } from '../AgeChart.tsx';

const MOST_PAYMENTS = 6;

interface DayDetailsProperties {
  readonly date: string;
  readonly age: number;
  readonly paid: Paid[];
  readonly average: number;
}

export function DayDetails({ date, age, paid, average }: DayDetailsProperties) {
  return (
    <Details
      title={`${formatDate(date)}: ${days(Math.round(age))} old`}
      rows={paid.slice(0, MOST_PAYMENTS).map((event) => ({ name: event.name, value: days(event.age) }))}
    >
      {paid.length > MOST_PAYMENTS && <Muted small>and {paid.length - MOST_PAYMENTS} more</Muted>}
      <Muted small>
        Average over {AVERAGED_DAYS} days: {days(Math.round(average))}
      </Muted>
    </Details>
  );
}
