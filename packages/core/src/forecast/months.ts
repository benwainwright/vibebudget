import { sum } from '../money.ts';
import { addMonths, lastDayOf, monthOf, monthRange, type IsoDate, type Month } from '../month.ts';
import { lowestOf } from './lowest.ts';
import type { ForecastDay, ForecastEvent, ForecastMonth } from './types.ts';

interface ForecastDays {
  from: IsoDate;
  to: IsoDate;
  days: readonly ForecastDay[];
  events: readonly ForecastEvent[];
  /** Every day known, those before the forecast starts too. */
  known: readonly ForecastDay[];
  /** The day before it starts: what's on hand going into it. */
  before: Omit<ForecastDay, 'date'>;
}

/** What goes in and out in a month, and what targets and payments ask for that isn't there. */
function movementsIn(
  events: readonly ForecastEvent[],
  month: Month,
): Pick<ForecastMonth, 'income' | 'bills' | 'unfunded' | 'alreadySpent'> {
  const lines = events.filter((event) => monthOf(event.date) === month);
  const income = sum(lines.map((event) => (event.kind === 'scheduled' ? Math.max(event.amount, 0) : 0)));
  const alreadySpent = sum(lines.map((event) => event.alreadySpent));
  return {
    income,
    bills: sum(lines.map((event) => event.amount)) - income,
    unfunded: sum(lines.map((event) => event.short)) + alreadySpent,
    alreadySpent,
  };
}

/** The forecast month by month, each carrying on from the one before. */
export function summariseMonths({ from, to, days, events, known, before }: ForecastDays): ForecastMonth[] {
  const lowestIn = (month: Month) => lowestOf(known.filter((day) => monthOf(day.date) === month));
  const isCutShort = (month: Month) => month === monthOf(to) && to !== lastDayOf(month);
  return monthRange(monthOf(from), monthOf(to)).reduce<ForecastMonth[]>((months, month) => {
    const last = days.findLast((day) => monthOf(day.date) === month) as ForecastDay;
    const previous = months.at(-1);
    const lowest = lowestIn(month) as ForecastDay;
    const low = previous?.lowest ?? lowestIn(addMonths(monthOf(from), -1));
    return [
      ...months,
      {
        month,
        opening: previous?.closing ?? before.balance,
        ...movementsIn(events, month),
        closing: last.balance,
        setAside: last.setAside,
        lowest,
        growth: low === null || isCutShort(month) ? null : lowest.balance - low.balance,
      },
    ];
  }, []);
}
