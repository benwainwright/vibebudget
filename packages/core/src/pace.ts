import { listLinesOf } from './budget/compute-budget.ts';
import { computeFirstDifference, groupBy } from './collections.ts';
import { listBillsDue, type BillAtRisk, type CategoryPace, type PayPeriod } from './dashboard.ts';
import type { RecurringTransaction } from './matching.ts';
import { sum, type Minor } from './money.ts';
import { addDays, addMonths, computeDayOfMonth, getLastDayOf, getMonthOf, listMonths, type IsoDate, type Month } from './month.ts';
import type { ScheduleMatch } from './scheduled.ts';
import type { BudgetCategoryLine, BudgetMonth } from './types.ts';
import { PENCE_PER_POUND } from './units.ts';

export const PACE_HISTORY_MONTHS = 3;

const LEAST_PURCHASES = 4;
const LEAST_SHORT = 1000;
const LEAST_SHARE_SHORT = 0.4;

export interface EverydaySpending {
  month: Month;
  categoryId: string;
  spent: Minor;
  purchases: number;
}

interface Calendar {
  month: Month;
  today: IsoDate;
  day: number;
  daysInMonth: number;
  daysLeft: number;
}

function buildCalendar(today: IsoDate): Calendar {
  const month = getMonthOf(today);
  const day = computeDayOfMonth(today);
  const daysInMonth = computeDayOfMonth(getLastDayOf(month));
  return { month, today, day, daysInMonth, daysLeft: daysInMonth - day };
}

const sumSpentIn = (spending: readonly EverydaySpending[], month: Month): Minor =>
  sum(spending.filter((each) => each.month === month).map(({ spent }) => spent));

function computeUsualSpending(spending: readonly EverydaySpending[], month: Month): Minor | null {
  const spent = listMonths(addMonths(month, -PACE_HISTORY_MONTHS), addMonths(month, -1)).map((each) => sumSpentIn(spending, each));
  const first = spent.findIndex((amount) => amount !== 0);
  const counted = first === -1 ? [] : spent.slice(first);
  return counted.length === 0 ? null : Math.max(sum(counted) / counted.length, 0);
}

function computeLikelyPerDay(spending: readonly EverydaySpending[], { month, day, daysInMonth, daysLeft }: Calendar): number {
  const spent = Math.max(sumSpentIn(spending, month), 0);
  const usual = computeUsualSpending(spending, month);
  return usual === null ? spent / day : (spent + (usual * daysLeft) / daysInMonth) / daysInMonth;
}

const isShortEnoughToWarn = (short: number, likely: number): boolean => short >= LEAST_SHORT && short >= likely * LEAST_SHARE_SHORT;

const roundUpToPound = (amount: number): Minor => Math.ceil(amount / PENCE_PER_POUND) * PENCE_PER_POUND;

interface PaceInput {
  line: BudgetCategoryLine;
  bills: Minor;
  spending: readonly EverydaySpending[];
  calendar: Calendar;
}

function findPace({ line, bills, spending, calendar }: PaceInput): CategoryPace[] {
  const { month, today, daysLeft } = calendar;
  const left = line.available - bills;
  const purchases = sum(spending.filter((each) => each.month === month).map((each) => each.purchases));
  if (left <= 0 || purchases < LEAST_PURCHASES) {
    return [];
  }
  const likelyPerDay = computeLikelyPerDay(spending, calendar);
  const likely = likelyPerDay * daysLeft;
  const short = likely - left;
  const pace = { categoryId: line.id, name: line.name, left, isAfterBills: bills > 0, perDay: Math.floor(left / daysLeft) };
  if (short <= 0) {
    return [{ ...pace, short: 0, runsOutOn: null }];
  }
  return isShortEnoughToWarn(short, likely)
    ? [{ ...pace, short: roundUpToPound(short), runsOutOn: addDays(today, Math.floor(left / likelyPerDay) + 1) }]
    : [];
}

const LAST = '9999-12-31';

const compareSoonestToRunOut = (first: CategoryPace, second: CategoryPace): number =>
  computeFirstDifference((first.runsOutOn ?? LAST).localeCompare(second.runsOutOn ?? LAST), first.name.localeCompare(second.name));

interface CategoryPacesInput {
  budget: BudgetMonth;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  period: PayPeriod;
  today: IsoDate;
  spending: readonly EverydaySpending[];
  billsAtRisk: readonly Pick<BillAtRisk, 'categoryId'>[];
}

function mapBillsThisMonth({ period, today, ...input }: Omit<CategoryPacesInput, 'spending' | 'billsAtRisk'>): Map<string, Minor> {
  const month = getMonthOf(today);
  const start = `${month}-01`;
  const untilMonthEnd = { ...period, from: period.from < start ? period.from : start, to: getLastDayOf(month) };
  return new Map(listBillsDue({ ...input, period: untilMonthEnd, today }).map(({ categoryId, needed }) => [categoryId, needed]));
}

export function listCategoryPaces({ spending, billsAtRisk, ...input }: CategoryPacesInput): CategoryPace[] {
  const calendar = buildCalendar(input.today);
  if (calendar.daysLeft === 0) {
    return [];
  }
  const bills = mapBillsThisMonth(input);
  const byCategory = groupBy(spending, ({ categoryId }) => categoryId);
  const warnedOf = new Set(billsAtRisk.map(({ categoryId }) => categoryId));
  return listLinesOf(input.budget)
    .filter(({ id }) => !warnedOf.has(id))
    .flatMap((line) => findPace({ line, bills: bills.get(line.id) ?? 0, spending: byCategory.get(line.id) ?? [], calendar }))
    .toSorted(compareSoonestToRunOut);
}
