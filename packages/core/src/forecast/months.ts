import { requirePresent } from '#src/lookup.ts';
import { sum } from '#src/money.ts';
import { addMonths, getLastDayOf, getMonthOf, listMonths, type IsoDate, type Month } from '#src/month.ts';
import { findLowestOf } from './lowest.ts';
import type { ForecastDay, ForecastEvent, ForecastMonth } from './types.ts';

interface ForecastDays {
  from: IsoDate;
  to: IsoDate;
  days: readonly ForecastDay[];
  events: readonly ForecastEvent[];
  known: readonly ForecastDay[];
  before: Omit<ForecastDay, 'date'>;
}

function buildMovementsIn(
  events: readonly ForecastEvent[],
  month: Month,
): Pick<ForecastMonth, 'income' | 'bills' | 'unfunded' | 'alreadySpent'> {
  const lines = events.filter((event) => getMonthOf(event.date) === month);
  const income = sum(lines.map((event) => (event.kind === 'scheduled' ? Math.max(event.amount, 0) : 0)));
  const alreadySpent = sum(lines.map((event) => event.alreadySpent));
  return {
    income,
    bills: sum(lines.map((event) => event.amount)) - income,
    unfunded: sum(lines.map((event) => event.short)) + alreadySpent,
    alreadySpent,
  };
}

export function summariseMonths({ from, to, days, events, known, before }: ForecastDays): ForecastMonth[] {
  const findLowestIn = (month: Month) => findLowestOf(known.filter((day) => getMonthOf(day.date) === month));
  const isCutShort = (month: Month) => month === getMonthOf(to) && to !== getLastDayOf(month);
  const months: ForecastMonth[] = [];
  let opening = before.balance;
  let low = findLowestIn(addMonths(getMonthOf(from), -1));
  const shown = listMonths(getMonthOf(from), getMonthOf(to));
  for (const month of shown) {
    const last = requirePresent(days.findLast((day) => getMonthOf(day.date) === month));
    const lowest = requirePresent(findLowestIn(month));
    const growth = low === null || isCutShort(month) ? null : lowest.balance - low.balance;
    months.push({ month, opening, ...buildMovementsIn(events, month), closing: last.balance, setAside: last.setAside, lowest, growth });
    opening = last.balance;
    low = lowest;
  }
  return months;
}
