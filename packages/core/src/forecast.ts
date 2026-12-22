import { autoBudget } from './autobudget.ts';
import { computeBudget, isSnoozed, targetIn, type BudgetInput } from './budget.ts';
import { LATE_DAYS, addDays, longestPeriod, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addMonths, monthOf, monthRange, type IsoDate, type Month } from './month.ts';
import { payments, shares, unpaidPayments } from './payments.ts';
import type { ScheduleMatch } from './scheduled.ts';
import { isShortTarget, ruleOf, targetDates } from './targets.ts';
import { INCOME_CATEGORY_ID, type BudgetCategoryLine } from './types.ts';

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
  /** How much of what a target is missing is because it's been spent already, rather than never funded. */
  alreadySpent: Minor;
  /** How much of it comes out of what's set aside for longer targets, which `balance` already leaves out. */
  fromSetAside: Minor;
  /** Money on hand once it's gone through, less what's set aside for longer targets. */
  balance: Minor;
  /** What's then set aside for longer targets. */
  setAside: Minor;
}

export interface ForecastDay {
  date: IsoDate;
  /** Money on hand at the end of the day, less what's set aside for longer targets. */
  balance: Minor;
  /** What's set aside for longer targets: with `balance`, all the money in the accounts. */
  setAside: Minor;
}

export interface ForecastMonth {
  month: Month;
  /** Money on hand at the start (today, for this month), less what's set aside for longer targets. */
  opening: Minor;
  /** Scheduled money coming in. */
  income: Minor;
  /** Scheduled payments and targets spent, as a negative amount. */
  bills: Minor;
  /** What targets falling due asked for that the budget didn't have for them. */
  unfunded: Minor;
  /** How much of `unfunded` is because it's been spent already. */
  alreadySpent: Minor;
  closing: Minor;
  /** What's set aside for longer targets at the end. */
  setAside: Minor;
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
  /** Everything in the accounts on the budget now. */
  opening: Minor;
  days: ForecastDay[];
  events: ForecastEvent[];
  months: ForecastMonth[];
  lowest: ForecastDay;
  /** The first day bills would need money set aside for longer targets, or null if they never do. */
  firstShortDay: IsoDate | null;
  /** The first day the accounts drop below zero, counting what's set aside too, or null if they never do. */
  firstEmptyDay: IsoDate | null;
  /** Payments there wouldn't be enough for without using what's set aside for longer targets. */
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

type Planned = Omit<ForecastEvent, 'balance' | 'funded' | 'alreadySpent' | 'setAside' | 'fromSetAside'> & {
  /** When it was expected, if that has passed. */
  expected: IsoDate;
  /** For a scheduled payment, what it gives or takes from each category. */
  parts: { categoryId: string | null; amount: Minor }[];
};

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
 *   holds may be set aside for a bill early next month. From the month after
 *   the last of them, it spends its target instead.
 * - A category with a target spends it each time it falls due: as much of it
 *   as the category has by then, or with `targets: 'full'` all of it. One
 *   that comes round at least monthly isn't due in a month it's snoozed.
 *
 * On a day, money in comes before money out.
 *
 * What categories hold for longer targets (those that come round less than
 * monthly, or once) is left out of the balances. It's spoken for, so saving
 * for something a year away isn't a buffer for the bills: only money for
 * bills, shorter targets and Ready to Assign is.
 */
export function forecast(input: ForecastInput): Forecast {
  const { today, recurring } = input;
  const thisMonth = monthOf(today);
  const to = lastDay(addMonths(thisMonth, input.months));

  const planned: Planned[] = [];
  // Each category's last scheduled payment out. One whose schedules have all finished isn't here.
  const scheduledUntil = new Map<string, IsoDate>();
  for (const schedule of recurring) {
    const paid = input.matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
    if (schedule.categoryId !== null && schedule.amount !== null && schedule.amount < 0) {
      // Far enough ahead for the next one after the forecast ends, however long that is.
      const ahead = schedule.frequency === 'once' ? '9999-12-31' : addDays(to, longestPeriod(schedule.frequency));
      const last = [
        ...unpaidPayments(schedule, paid, addDays(today, -LATE_DAYS), today).map(() => today),
        ...payments(schedule, `${thisMonth}-01`, ahead).map((payment) => payment.date),
      ].pop();
      const known = scheduledUntil.get(schedule.categoryId);
      if (last && (known === undefined || last > known)) scheduledUntil.set(schedule.categoryId, last);
    }
    for (const payment of unpaidPayments(schedule, paid, addDays(today, -LATE_DAYS), to)) {
      const { date, amount } = payment;
      if (amount === null) continue;
      const late = date < today;
      planned.push({
        date: late ? today : date,
        expected: date,
        parts: shares(schedule, payment) as Planned['parts'],
        name: schedule.name,
        amount,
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
      // Once they've finished, or without a date to go by, its target is.
      if (category.hidden || month <= monthOf(scheduledUntil.get(category.id) ?? '')) continue;
      const set = targetIn(input.budget.targets, category.id, month);
      if (set?.amount == null) continue;
      const rule = ruleOf({ ...set, amount: set.amount });
      // Snoozed, a short target isn't due this month; a longer one still is.
      if (isShortTarget(rule) && isSnoozed(input.budget.snoozes, category.id, month)) continue;
      for (const date of targetDates(rule, start, lastDay(month))) {
        planned.push({
          date,
          expected: date,
          parts: [],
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
  // What's set aside before today's sharing out, for the days already gone.
  const longNow = longTargets(budget, thisMonth);
  const past = pastDays(input, (month) => setAsideFor(budget, longNow, month));
  let onHand = input.opening;
  let setAside = setAsideFor(budget, longNow, thisMonth);
  const starting = onHand - setAside;
  const spentEarly = spentAhead(budget, today);
  shareOut(today);

  const placed: ForecastEvent[] = [];
  const days: ForecastDay[] = [];
  const summaries: ForecastMonth[] = [];
  let next = 0;
  let long = longNow;
  for (let date = today; date <= to; date = addDays(date, 1)) {
    const month = monthOf(date);
    let summary = summaries.at(-1);
    if (summary?.month !== month) {
      summary = {
        month,
        opening: summaries.at(-1)?.closing ?? starting,
        income: 0,
        bills: 0,
        unfunded: 0,
        alreadySpent: 0,
        closing: 0,
        setAside: 0,
        lowest: { date, balance: Number.POSITIVE_INFINITY, setAside: 0 },
        growth: null,
      };
      summaries.push(summary);
      // What's assigned to a month is set aside once the month comes.
      long = longTargets(budget, month);
      setAside = setAsideFor(budget, long, month);
    }
    for (; next < planned.length && (planned[next] as Planned).date === date; next++) {
      const { expected, parts, ...event } = planned[next] as Planned;
      let funded: Minor | null = null;
      let alreadySpent: Minor = 0;
      if (event.kind === 'target') {
        // Every category with a target is in the budget, in its group.
        const { available } = computeBudget(budget, month)
          .groups.flatMap((group) => group.categories)
          .find((found) => found.id === event.categoryId) as BudgetCategoryLine;
        funded = Math.min(-event.amount, Math.max(available, 0));
        const missing = -event.amount - funded;
        summary.unfunded += missing;
        const early = spentEarly.get(event.categoryId as string);
        if (early && date <= early.until) {
          alreadySpent = Math.min(missing, early.amount);
          early.amount -= alreadySpent;
          summary.alreadySpent += alreadySpent;
          // A longer target's spending is only out of what it saved for the next time it's due.
          if (early.once) spentEarly.delete(event.categoryId as string);
        }
        if (input.targets === 'funded') event.amount = 0 - funded;
      } else {
        paid.set(event.recurringId as string, [...(paid.get(event.recurringId as string) ?? []), expected]);
      }
      onHand += event.amount;
      const before = setAside;
      for (const part of event.kind === 'target' ? [event] : parts) {
        const category = part.categoryId ?? (part.amount > 0 ? INCOME_CATEGORY_ID : null);
        transactions.push({ date, amount: part.amount, categoryId: category });
        if (category !== null && long.has(category)) setAside = setAsideFor(budget, long, month);
      }
      const fromSetAside = Math.max(before - setAside, 0);
      if (event.amount > 0) summary.income += event.amount;
      else summary.bills += event.amount;
      // Once the day's money is all in, it's shared out.
      const following = planned[next + 1];
      if (event.amount > 0 && !(following?.date === date && following.amount > 0)) {
        shareOut(date);
        setAside = setAsideFor(budget, long, month);
      }
      placed.push({ ...event, funded, alreadySpent, fromSetAside, balance: onHand - setAside, setAside });
    }
    const day = { date, balance: onHand - setAside, setAside };
    summary.closing = day.balance;
    summary.setAside = setAside;
    if (day.balance < summary.lowest.balance) summary.lowest = day;
    days.push(day);
  }

  const lowest = lowestOf(days) as ForecastDay;
  const lastMonthLowest = buildBuffer(thisMonth, past, summaries);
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
    firstEmptyDay: days.find((day) => day.balance + day.setAside < 0)?.date ?? null,
    // One paid for by what was set aside for it isn't short, unless the accounts are empty.
    shortPayments: placed.filter(
      (event) => event.amount < 0 && event.balance < 0 && (event.fromSetAside < -event.amount || event.balance + event.setAside < 0),
    ),
    unfunded: summaries.reduce((total, month) => total + month.unfunded, 0),
    lastMonthLowest,
  };
}

interface SpentAhead {
  amount: Minor;
  /** The last day a target falling due can be missing it. */
  until: IsoDate;
  /** Only the next time the target is due can be. */
  once: boolean;
}

/**
 * What each category with a target has already spent of the money for the
 * times it's still to fall due:
 *
 * - One that comes round at least monthly: what's been spent this month past
 *   what it asked for on the dates already gone. £150 spent of £40 a week,
 *   with three weeks gone, is £30 of the fourth's.
 * - A longer one: what counts as saved towards the next time it's due, but
 *   isn't in the category any more.
 */
function spentAhead(budget: BudgetInput, today: IsoDate): Map<string, SpentAhead> {
  const month = monthOf(today);
  const found = new Map<string, SpentAhead>();
  for (const line of computeBudget(budget, month).groups.flatMap((group) => group.categories)) {
    if (line.targetRule === null) continue;
    const gone = targetDates(line.targetRule, `${month}-01`, addDays(today, -1)).length;
    if (isShortTarget(line.targetRule)) {
      const amount = -line.activity - line.targetRule.amount * gone;
      if (amount > 0) found.set(line.id, { amount, until: lastDay(month), once: false });
    } else if (gone === 0 && line.targetProgress) {
      const amount = line.targetProgress.saved - line.available;
      if (amount > 0) found.set(line.id, { amount, until: '9999-12-31', once: true });
    }
  }
  return found;
}

/** The categories whose target in the month is saved for over several: it comes round less than monthly, or once. */
function longTargets(budget: BudgetInput, month: Month): Set<string> {
  const long = budget.categories.filter((category) => {
    const set = targetIn(budget.targets, category.id, month);
    return set?.amount != null && !isShortTarget(ruleOf({ ...set, amount: set.amount }));
  });
  return new Set(long.map((category) => category.id));
}

/** What those categories hold in the month. */
function setAsideFor(budget: BudgetInput, categories: ReadonlySet<string>, month: Month): Minor {
  if (categories.size === 0) return 0;
  return computeBudget(budget, month)
    .groups.flatMap((group) => group.categories)
    .reduce((total, line) => (categories.has(line.id) ? total + Math.max(line.available, 0) : total), 0);
}

const lowestOf = (days: readonly ForecastDay[]): ForecastDay | null =>
  days.reduce<ForecastDay | null>((low, day) => (low === null || day.balance < low.balance ? day : low), null);

/**
 * What was on hand at the end of each day from the start of last month to
 * yesterday: what's on hand now, less what came in and went out since. What
 * was set aside is only known a month at a time, so it's as the month ended.
 */
function pastDays({ today, opening, recent }: ForecastInput, setAsideIn: (month: Month) => Minor): ForecastDay[] {
  if (!recent) return [];
  const thisMonth = monthOf(today);
  const [last, current] = [setAsideIn(addMonths(thisMonth, -1)), setAsideIn(thisMonth)];
  const days: ForecastDay[] = [];
  for (let date = `${addMonths(thisMonth, -1)}-01`; date < today; date = addDays(date, 1)) {
    const since = recent.reduce((total, change) => (change.date > date ? total + change.amount : total), 0);
    const setAside = monthOf(date) === thisMonth ? current : last;
    days.push({ date, balance: opening - since - setAside, setAside });
  }
  return days;
}

/** Works out each month's growth in its lowest point, and returns last month's lowest. */
function buildBuffer(thisMonth: Month, past: readonly ForecastDay[], months: ForecastMonth[]): ForecastDay | null {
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
