import { autoBudget } from './autobudget.ts';
import { computeBudget, targetIn, type BudgetInput } from './budget.ts';
import { addDays, isPaid, occurrences, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { dateBounds } from './query/index.ts';
import { addMonths, monthOf, monthRange, type IsoDate, type Month } from './month.ts';
import type { ScheduleMatch } from './scheduled.ts';
import { ruleOf, targetDates } from './targets.ts';
import { INCOME_CATEGORY_ID, type BudgetCategoryLine } from './types.ts';

/** How far back a scheduled payment that never came is still expected. */
const LATE_DAYS = 31;

/**
 * How targets are spent when they fall due.
 *
 * funded: only what the budget has for them by then, once each income has
 * been shared out with auto budget. full: the whole target, funded or not.
 */
export const FORECAST_TARGETS = ['funded', 'full'] as const;
export type ForecastTargets = (typeof FORECAST_TARGETS)[number];

/** A dated payment in or out that the forecast expects. */
export interface ForecastEvent {
  date: IsoDate;
  name: string;
  /** Signed like a transaction: negative for money going out. */
  amount: Minor;
  /** scheduled: from a schedule; target: a category's target falling due that day. */
  kind: 'scheduled' | 'target';
  recurringId: string | null;
  categoryId: string | null;
  /** Its date has passed without it being seen, so it's expected today. */
  late: boolean;
  /** For a target: what it asks for, as a negative amount; `amount` may be less when it isn't all funded. */
  target: Minor | null;
  /** For a target: how much of it the budget has by then. */
  funded: Minor | null;
  /** Money on hand once it's gone through. */
  balance: Minor;
}

export interface ForecastDay {
  date: IsoDate;
  /** Money on hand at the end of the day. */
  balance: Minor;
}

export interface ForecastMonth {
  month: Month;
  /** Money on hand at the start (today, for this month). */
  opening: Minor;
  /** Scheduled money coming in. */
  income: Minor;
  /** Scheduled payments and targets spent, as a negative amount. */
  bills: Minor;
  /** What targets falling due asked for that the budget didn't have for them. */
  unfunded: Minor;
  closing: Minor;
  /** The month's lowest point. This month's counts the days already gone, when what happened in them is known. */
  lowest: ForecastDay;
  /**
   * How far the month's lowest point is above last month's: the buffer it
   * builds, or loses when negative. This month's lowest counts the days
   * already gone. Null when last month isn't known.
   */
  growth: Minor | null;
}

export interface Forecast {
  from: IsoDate;
  to: IsoDate;
  targets: ForecastTargets;
  /** Money on hand now: what's in the accounts on the budget. */
  opening: Minor;
  days: ForecastDay[];
  events: ForecastEvent[];
  months: ForecastMonth[];
  lowest: ForecastDay;
  /** The first day money on hand drops below zero, or null if it never does. */
  firstShortDay: IsoDate | null;
  /** Payments that would leave less than nothing on hand. */
  shortPayments: ForecastEvent[];
  /** What targets falling due asked for that the budget didn't have for them, in all. */
  unfunded: Minor;
  /** The lowest money on hand got last month, or null when it isn't known. */
  lastMonthLowest: ForecastDay | null;
}

export interface ForecastInput {
  today: IsoDate;
  /** Forecasts this many whole months after the current one. */
  months: number;
  /** Money in the accounts on the budget now. */
  opening: Minor;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  /** The budget as it stands, which the forecast plays forward. */
  budget: BudgetInput;
  targets: ForecastTargets;
  /**
   * Money in and out of the accounts on the budget from the start of last
   * month, which tells what was on hand each day before today.
   */
  recent?: readonly { date: IsoDate; amount: Minor }[];
}

const lastDay = (month: Month): IsoDate => addDays(`${addMonths(month, 1)}-01`, -1);

type Planned = Omit<ForecastEvent, 'balance' | 'funded'> & { due: IsoDate };

/**
 * Money on hand each day from today, if every scheduled payment is made and
 * each income is shared out with auto budget as it comes in:
 *
 * - Ready to Assign is shared out today, as auto budget would.
 * - Scheduled payments in and out land on their dates. One that's late (not
 *   seen, up to a month back) is expected today; ones already seen are
 *   already in the balance. Each scheduled income is shared out with auto
 *   budget on the day it comes, once the day's money in is all in.
 * - A category with scheduled payments out spends only those: the money it
 *   holds may be set aside for a bill early next month.
 * - A category with a target spends it each time it falls due: as much of it
 *   as the category has by then, or with `targets: 'full'` all of it.
 *
 * On a day, money in comes before money out.
 */
export function forecast(input: ForecastInput): Forecast {
  const { today, recurring } = input;
  const thisMonth = monthOf(today);
  const to = lastDay(addMonths(thisMonth, input.months));

  const planned: Planned[] = [];
  const scheduledCategories = new Set<string>();
  for (const schedule of recurring) {
    if (schedule.amount === null) continue;
    if (schedule.categoryId !== null && schedule.amount < 0) scheduledCategories.add(schedule.categoryId);
    const paid = input.matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
    const from = [addDays(today, -LATE_DAYS), schedule.anchorDate ?? '', dateBounds(schedule.query).from ?? ''].sort().pop() as IsoDate;
    for (const date of occurrences(schedule, from, to)) {
      if (isPaid(schedule, date, paid)) continue;
      const late = date < today;
      planned.push({
        date: late ? today : date,
        due: date,
        name: schedule.name,
        amount: schedule.amount,
        kind: 'scheduled',
        recurringId: schedule.id,
        categoryId: schedule.categoryId,
        late,
        target: null,
      });
    }
  }

  for (const month of monthRange(thisMonth, monthOf(to))) {
    const start = month === thisMonth ? today : `${month}-01`;
    for (const category of input.budget.categories) {
      // Its schedules are its spending, whenever they fall: money set aside now may be for a bill next month.
      if (category.hidden || scheduledCategories.has(category.id)) continue;
      const set = targetIn(input.budget.targets, category.id, month);
      if (set?.amount == null) continue;
      const rule = ruleOf({ ...set, amount: set.amount });
      for (const date of targetDates(rule, start, lastDay(month))) {
        planned.push({
          date,
          due: date,
          name: category.name,
          amount: -rule.amount,
          kind: 'target',
          recurringId: null,
          categoryId: category.id,
          late: false,
          target: -rule.amount,
        });
      }
    }
  }

  // Money in first, then out; then by name, so the order is the same each time.
  planned.sort((a, b) => a.date.localeCompare(b.date) || Number(b.amount > 0) - Number(a.amount > 0) || a.name.localeCompare(b.name));

  // The budget as it plays out: what's assigned, and what's been spent.
  const transactions = [...input.budget.transactions];
  const assignments = [...input.budget.assignments];
  const budget: BudgetInput = { ...input.budget, transactions, assignments };
  const paid = new Map<string, IsoDate[]>();
  for (const match of input.matches) {
    if (match.recurringId !== null) paid.set(match.recurringId, [...(paid.get(match.recurringId) ?? []), match.date]);
  }
  const shareOut = (date: IsoDate) => assignments.push(...autoBudget({ budget, schedules: recurring, paid, today: date }).assignments);
  shareOut(today);

  const placed: ForecastEvent[] = [];
  const days: ForecastDay[] = [];
  const summaries: ForecastMonth[] = [];
  let balance = input.opening;
  let next = 0;
  for (let date = today; date <= to; date = addDays(date, 1)) {
    const month = monthOf(date);
    let summary = summaries.at(-1);
    if (summary?.month !== month) {
      summary = {
        month,
        opening: balance,
        income: 0,
        bills: 0,
        unfunded: 0,
        closing: balance,
        lowest: { date, balance: Number.POSITIVE_INFINITY },
        growth: null,
      };
      summaries.push(summary);
    }
    for (; next < planned.length && (planned[next] as Planned).date === date; next++) {
      const { due, ...event } = planned[next] as Planned;
      let funded: Minor | null = null;
      if (event.kind === 'target') {
        // Every category with a target is in the budget, in its group.
        const { available } = computeBudget(budget, month)
          .groups.flatMap((group) => group.categories)
          .find((found) => found.id === event.categoryId) as BudgetCategoryLine;
        funded = Math.min(-event.amount, Math.max(available, 0));
        summary.unfunded += -event.amount - funded;
        if (input.targets === 'funded') event.amount = 0 - funded;
      } else {
        paid.set(event.recurringId as string, [...(paid.get(event.recurringId as string) ?? []), due]);
      }
      balance += event.amount;
      const category = event.categoryId ?? (event.amount > 0 ? INCOME_CATEGORY_ID : null);
      transactions.push({ date, amount: event.amount, categoryId: category });
      placed.push({ ...event, funded, balance });
      if (event.amount > 0) summary.income += event.amount;
      else summary.bills += event.amount;
      // Once the day's money is all in, it's shared out.
      const following = planned[next + 1];
      if (event.amount > 0 && !(following?.date === date && following.amount > 0)) shareOut(date);
    }
    summary.closing = balance;
    if (balance < summary.lowest.balance) summary.lowest = { date, balance };
    days.push({ date, balance });
  }

  const lowest = lowestOf(days) as ForecastDay;
  const lastMonthLowest = buildBuffer(input, summaries);
  return {
    from: today,
    to,
    targets: input.targets,
    opening: input.opening,
    days,
    events: placed,
    months: summaries,
    lowest,
    firstShortDay: days.find((day) => day.balance < 0)?.date ?? null,
    shortPayments: placed.filter((event) => event.amount < 0 && event.balance < 0),
    unfunded: summaries.reduce((total, month) => total + month.unfunded, 0),
    lastMonthLowest,
  };
}

const lowestOf = (days: readonly ForecastDay[]): ForecastDay | null =>
  days.reduce<ForecastDay | null>((low, day) => (low === null || day.balance < low.balance ? day : low), null);

/**
 * What was on hand at the end of each day from the start of last month to
 * yesterday: what's on hand now, less what came in and went out since.
 */
function pastDays({ today, opening, recent }: ForecastInput): ForecastDay[] {
  if (!recent) return [];
  const days: ForecastDay[] = [];
  for (let date = `${addMonths(monthOf(today), -1)}-01`; date < today; date = addDays(date, 1)) {
    const since = recent.reduce((total, change) => (change.date > date ? total + change.amount : total), 0);
    days.push({ date, balance: opening - since });
  }
  return days;
}

/** Works out each month's growth in its lowest point, and returns last month's lowest. */
function buildBuffer(input: ForecastInput, months: ForecastMonth[]): ForecastDay | null {
  const thisMonth = monthOf(input.today);
  const past = pastDays(input);
  const lastMonthLowest = lowestOf(past.filter((day) => monthOf(day.date) !== thisMonth));
  let previous = lastMonthLowest;
  for (const month of months) {
    const gone = month.month === thisMonth ? past.filter((day) => monthOf(day.date) === thisMonth) : [];
    const low = lowestOf([...gone, month.lowest]) as ForecastDay;
    month.lowest = low;
    month.growth = previous === null ? null : low.balance - previous.balance;
    previous = low;
  }
  return lastMonthLowest;
}
