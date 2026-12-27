import { required } from '#src/lookup.ts';
import { sum } from '#src/money.ts';
import { addMonths, lastDayOf, monthOf, monthRange, type IsoDate, type Month } from '#src/month.ts';
import { lowestOf } from './lowest.ts';
import type { ForecastDay, ForecastEvent, ForecastMonth } from './types.ts';

interface ForecastDays {
  from: IsoDate;
  to: IsoDate;
  days: readonly ForecastDay[];
  events: readonly ForecastEvent[];
  known: readonly ForecastDay[];
  before: Omit<ForecastDay, 'date'>;
}

function movementsIn(
  events: readonly ForecastEvent[],
  month: Month,
): Pick<ForecastMonth, 'income' | 'bills' | 'unfunded' | 'alreadySpent'> {
  const lines = events.filter((event) => monthOf(event.date) === month);
  const income = sum(
    lines.map((event) => (event.kind === 'scheduled' ? Math.max(event.amount, 0) : 0)),
  );
  const alreadySpent = sum(lines.map((event) => event.alreadySpent));
  return {
    income,
    bills: sum(lines.map((event) => event.amount)) - income,
    unfunded: sum(lines.map((event) => event.short)) + alreadySpent,
    alreadySpent,
  };
}

export function summariseMonths({
  from,
  to,
  days,
  events,
  known,
  before,
}: ForecastDays): ForecastMonth[] {
  const lowestIn = (month: Month) => lowestOf(known.filter((day) => monthOf(day.date) === month));
  const isCutShort = (month: Month) => month === monthOf(to) && to !== lastDayOf(month);
  const months: ForecastMonth[] = [];
  let opening = before.balance;
  let low = lowestIn(addMonths(monthOf(from), -1));
  const shown = monthRange(monthOf(from), monthOf(to));
  for (const month of shown) {
    const last = required(days.findLast((day) => monthOf(day.date) === month));
    const lowest = required(lowestIn(month));
    const growth = low === null || isCutShort(month) ? null : lowest.balance - low.balance;
    months.push({
      month,
      opening,
      ...movementsIn(events, month),
      closing: last.balance,
      setAside: last.setAside,
      lowest,
      growth,
    });
    opening = last.balance;
    low = lowest;
  }
  return months;
}
