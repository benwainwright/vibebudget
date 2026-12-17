import { addDays, isPaid, occurrences, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addMonths, monthOf, monthRange, type IsoDate, type Month } from './month.ts';
import type { ScheduleMatch } from './scheduled.ts';
import { isShortTarget, targetDates } from './targets.ts';
import type { BudgetMonth } from './types.ts';

/** How far back a scheduled payment that never came is still expected. */
const LATE_DAYS = 31;

/** A dated payment in or out that the forecast expects. */
export interface ForecastEvent {
  date: IsoDate;
  name: string;
  /** Signed like a transaction: negative for money going out. */
  amount: Minor;
  /** scheduled: from a schedule; target: a category saving up for something due that day. */
  kind: 'scheduled' | 'target';
  recurringId: string | null;
  categoryId: string | null;
  /** Its date has passed without it being seen, so it's expected today. */
  late: boolean;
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
  /** Scheduled payments and savings targets falling due, as a negative amount. */
  bills: Minor;
  /** Other budgeted spending, spread over the month's days, as a negative amount. */
  spending: Minor;
  closing: Minor;
  lowest: ForecastDay;
}

export interface Forecast {
  from: IsoDate;
  to: IsoDate;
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
}

export interface ForecastInput {
  today: IsoDate;
  /** Forecasts this many whole months after the current one. */
  months: number;
  /** Money in the accounts on the budget now. */
  opening: Minor;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  /**
   * The budget for each month from this one to the last forecast; a month
   * without one repeats this month's plan. None leaves only schedules moving money.
   */
  budgets: readonly BudgetMonth[];
}

/** Splits `total` over `count` days in whole pennies, the odd pennies going on the first days. */
function spread(total: Minor, count: number): Minor[] {
  const each = Math.trunc(total / count);
  const extra = total - each * count;
  return Array.from({ length: count }, (_, index) => each + (index < Math.abs(extra) ? Math.sign(extra) : 0));
}

const lastDay = (month: Month): IsoDate => addDays(`${addMonths(month, 1)}-01`, -1);
const lines = (budget: BudgetMonth | undefined) => budget?.groups.flatMap((group) => group.categories) ?? [];

/**
 * Money on hand each day from today, if the budget and schedules play out:
 *
 * - Scheduled payments in and out land on their dates. One that's late (not
 *   seen, up to a month back) is expected today; ones already seen are
 *   already in the balance.
 * - A category with scheduled payments out spends only those: the money it
 *   holds may be set aside for a bill early next month.
 * - A category saving up for something further off (a target due less often
 *   than monthly) keeps its money until the target's due date, when the
 *   target's amount goes out.
 * - Every other category spends what's budgeted for it evenly over the
 *   month: what it has available for the rest of this month, then what's
 *   assigned in later months, or what its target asks for, or failing those
 *   what it's assigned this month.
 *
 * Income only counts when it's scheduled. On a day, money in comes before
 * money out, and spread spending comes last.
 */
export function forecast(input: ForecastInput): Forecast {
  const { today } = input;
  const thisMonth = monthOf(today);
  const to = lastDay(addMonths(thisMonth, input.months));
  const months = monthRange(thisMonth, monthOf(to));
  const budgets = new Map(input.budgets.map((budget) => [budget.month, budget]));
  const current = new Map(lines(budgets.get(thisMonth)).map((line) => [line.id, line]));

  const events: Omit<ForecastEvent, 'balance'>[] = [];
  const scheduledCategories = new Set<string>();
  for (const schedule of input.recurring) {
    if (schedule.amount === null) continue;
    if (schedule.categoryId !== null && schedule.amount < 0) scheduledCategories.add(schedule.categoryId);
    const paid = input.matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
    const from = [addDays(today, -LATE_DAYS), schedule.anchorDate ?? '', schedule.matchFrom ?? ''].sort().pop() as IsoDate;
    for (const date of occurrences(schedule, from, to)) {
      if (isPaid(schedule, date, paid)) continue;
      const late = date < today;
      events.push({
        date: late ? today : date,
        name: schedule.name,
        amount: schedule.amount,
        kind: 'scheduled',
        recurringId: schedule.id,
        categoryId: schedule.categoryId,
        late,
      });
    }
  }

  /** Budgeted spending to spread over each day. */
  const daily = new Map<IsoDate, Minor>();
  for (const month of months) {
    const start = month === thisMonth ? today : `${month}-01`;
    const days = Math.round((Date.parse(lastDay(month)) - Date.parse(start)) / 86_400_000) + 1;
    const planned = new Map(lines(budgets.get(month)).map((line) => [line.id, line]));
    for (const [id, now] of current) {
      // Its schedules are its spending, whenever they fall: money set aside now may be for a bill next month.
      if (scheduledCategories.has(id)) continue;
      const line = planned.get(id) ?? now;
      const rule = line.targetRule;
      if (rule && !isShortTarget(rule)) {
        for (const date of targetDates(rule, start, lastDay(month))) {
          events.push({ date, name: line.name, amount: -rule.amount, kind: 'target', recurringId: null, categoryId: id, late: false });
        }
        continue;
      }
      const budgeted =
        month === thisMonth
          ? Math.max(0, now.available)
          : line !== now && line.assigned > 0
            ? line.assigned
            : (line.target ?? now.assigned);
      if (budgeted <= 0) continue;
      spread(budgeted, days).forEach((amount, index) => {
        const date = addDays(start, index);
        daily.set(date, (daily.get(date) ?? 0) - amount);
      });
    }
  }

  // Money in first, then out; then by name, so the order is the same each time.
  events.sort((a, b) => a.date.localeCompare(b.date) || Number(b.amount > 0) - Number(a.amount > 0) || a.name.localeCompare(b.name));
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
        spending: 0,
        closing: balance,
        lowest: { date, balance: Number.POSITIVE_INFINITY },
      };
      summaries.push(summary);
    }
    for (; next < events.length && (events[next] as ForecastEvent).date === date; next++) {
      const event = events[next] as Omit<ForecastEvent, 'balance'>;
      balance += event.amount;
      placed.push({ ...event, balance });
      if (event.amount > 0) summary.income += event.amount;
      else summary.bills += event.amount;
    }
    const spent = daily.get(date) ?? 0;
    balance += spent;
    summary.spending += spent;
    summary.closing = balance;
    if (balance < summary.lowest.balance) summary.lowest = { date, balance };
    days.push({ date, balance });
  }

  const lowest = days.reduce((low, day) => (day.balance < low.balance ? day : low), days[0] as ForecastDay);
  return {
    from: today,
    to,
    opening: input.opening,
    days,
    events: placed,
    months: summaries,
    lowest,
    firstShortDay: days.find((day) => day.balance < 0)?.date ?? null,
    shortPayments: placed.filter((event) => event.amount < 0 && event.balance < 0),
  };
}
