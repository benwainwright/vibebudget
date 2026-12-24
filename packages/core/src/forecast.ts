import { autoBudget } from './autobudget.ts';
import { computeBudget, isSnoozed, targetIn, type BudgetInput } from './budget.ts';
import { LATE_DAYS, addDays, longestPeriod, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addMonths, lastDayOf, monthOf, monthRange, type IsoDate, type Month } from './month.ts';
import { payments, shares, unpaidPayments } from './payments.ts';
import type { ScheduleMatch } from './scheduled.ts';
import { isShortTarget, ruleOf, shareDate, targetDates, type TargetRule } from './targets.ts';
import { INCOME_CATEGORY_ID, type BudgetCategoryLine } from './types.ts';

/**
 * How targets are spent when they fall due.
 *
 * funded: only what the budget has for them by then, once each income has
 * been shared out with auto budget. full: the whole target, funded or not.
 */
export const FORECAST_TARGETS = ['funded', 'full'] as const;
export type ForecastTargets = (typeof FORECAST_TARGETS)[number];

/** A line of the forecast's ledger: money expected in or out on a day. */
export interface ForecastEvent {
  date: IsoDate;
  name: string;
  /** Signed like a transaction: negative for money going out. */
  amount: Minor;
  /**
   * scheduled: from a schedule; target: a category's target falling due that
   * day; saving: a month's share of a longer target being put away. A saving
   * line is money in when auto budget takes some of it back.
   */
  kind: 'scheduled' | 'target' | 'saving';
  recurringId: string | null;
  categoryId: string | null;
  /** Its date has passed without it being seen, or the money for it being there, so it's expected now. */
  late: boolean;
  /** For a target or saving: what it asks for, as a negative amount; `amount` may be less when it isn't all funded. */
  target: Minor | null;
  /** For a target or saving: how much of it the budget has by then. */
  funded: Minor | null;
  /** How much of what a target is missing is because it's been spent already, rather than never funded. */
  alreadySpent: Minor;
  /** How much of a share missed earlier in the month this makes up. */
  catchUp: Minor;
  /** How much more it comes to, paid with what's set aside for longer targets: that left `balance` when it was put away. */
  fromSetAside: Minor;
  /** Money on hand once it's gone through. */
  balance: Minor;
  /** What's then set aside for longer targets. */
  setAside: Minor;
}

export interface ForecastDay {
  date: IsoDate;
  /** Money on hand at the end of the day: what's in the accounts, less what's been set aside for longer targets. */
  balance: Minor;
  /** What's set aside for longer targets: with `balance`, all the money in the accounts. */
  setAside: Minor;
}

export interface ForecastMonth {
  month: Month;
  /** Money on hand at the start, or when the forecast starts if that's later. */
  opening: Minor;
  /** Scheduled money coming in. */
  income: Minor;
  /** Scheduled payments, targets spent and shares of longer ones put away, as a negative amount. */
  bills: Minor;
  /** What targets asked for that the budget didn't have for them. */
  unfunded: Minor;
  /** How much of `unfunded` is because it's been spent already. */
  alreadySpent: Minor;
  closing: Minor;
  /** What's set aside for longer targets at the end. */
  setAside: Minor;
  /** The month's lowest point, counting the days before the forecast starts when what happened in them is known. */
  lowest: ForecastDay;
  /**
   * How far the month's lowest point is above the month before's: the buffer
   * it builds, or loses when negative. Null when the month before isn't known,
   * or the forecast ends partway through the month, with its lowest maybe to come.
   */
  growth: Minor | null;
}

export interface Forecast {
  from: IsoDate;
  to: IsoDate;
  targets: ForecastTargets;
  /** Everything in the accounts on the budget as it starts. */
  opening: Minor;
  /** How much of that is already set aside for longer targets, so isn't on hand. */
  setAside: Minor;
  days: ForecastDay[];
  /** The ledger: what's expected in and out, in order. The rest is worked out from it. */
  events: ForecastEvent[];
  months: ForecastMonth[];
  lowest: ForecastDay;
  /** The first day bills would need money set aside for longer targets, or null if they never do. */
  firstShortDay: IsoDate | null;
  /** The first day the accounts drop below zero, counting what's set aside too, or null if they never do. */
  firstEmptyDay: IsoDate | null;
  /** Payments there wouldn't be enough for without using what's set aside for longer targets. */
  shortPayments: ForecastEvent[];
  /** The lowest money on hand got in the month before the first, or null when it isn't known. */
  previousLowest: ForecastDay | null;
}

export interface ForecastInput {
  today: IsoDate;
  /** Forecasts this many whole months after the current one, none if left out, unless `between` says otherwise. */
  months?: number;
  /** The days to forecast, both included. Any before today are left out. */
  between?: { from: IsoDate; to: IsoDate };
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

type Line = Omit<ForecastEvent, 'balance' | 'setAside'>;

/** Something due on a day. What it comes to depends on what the budget has by then. */
interface Planned {
  date: IsoDate;
  /** When it was expected, if that has passed. */
  expected: IsoDate;
  name: string;
  /**
   * scheduled and target: as in the ledger. share: a month's share of a longer
   * target. final: a longer target falling due, which is paid with what was
   * put away for it, so it isn't in the ledger.
   */
  kind: 'scheduled' | 'target' | 'share' | 'final';
  amount: Minor;
  recurringId: string | null;
  categoryId: string | null;
  /** For a scheduled payment, what it gives or takes from each category. */
  parts: { categoryId: string | null; amount: Minor }[];
}

/** On a day, money in comes first, then money out, then what longer targets saved for. */
const rank = ({ kind, amount }: Planned) => (kind === 'final' ? 2 : amount > 0 ? 0 : 1);

/**
 * Money on hand each day, as a ledger of what's expected in and out from
 * today. It starts from everything in the accounts on the budget, less what's
 * already been put away for longer targets, then:
 *
 * - Ready to Assign is shared out today, as auto budget would.
 * - Scheduled payments in and out land on their dates. One that's late (not
 *   seen, up to a month back) is expected today; ones already seen are
 *   already in the balance. Each scheduled income is shared out with auto
 *   budget on the day it comes, once the day's money in is all in.
 * - A category with scheduled payments out spends only those: the money it
 *   holds may be set aside for a bill early next month. From the month after
 *   the last of them, it spends its target instead.
 * - A target that comes round at least monthly is spent each time it falls
 *   due: as much of it as the category has by then, or with `targets: 'full'`
 *   all of it. It isn't due in a month it's snoozed.
 * - A longer target (one that comes round less than monthly, or once) puts
 *   away its share each month, on the day of the month it's due. That counts
 *   as spent, so it isn't mistaken for a buffer, and the target itself falling
 *   due isn't in the ledger. If its share is only funded later in the month,
 *   it goes then.
 * - A scheduled payment from a category with a longer target is paid with this
 *   month's money first, then with what was put away for it, which has left
 *   the ledger already. One paid for entirely that way isn't in it.
 *
 * On a day, money in comes before money out.
 */
export function forecast(input: ForecastInput): Forecast {
  const { today } = input;
  const to = [input.between?.to ?? lastDayOf(addMonths(monthOf(today), input.months ?? 0)), today].sort()[1] as IsoDate;
  const from = [input.between?.from ?? today, today].sort()[1] as IsoDate;
  const { events: all, days: ahead, saved, past } = playForward(input, to);

  // The day before it starts: what's on hand going into it.
  const before =
    from === today
      ? { balance: input.opening - saved, setAside: saved }
      : (ahead[ahead.findIndex((day) => day.date === from) - 1] as ForecastDay);
  const days = ahead.filter((day) => day.date >= from);
  const events = all.filter((event) => event.date >= from);
  const known = [...past, ...ahead];
  const lowestIn = (month: Month) => lowestOf(known.filter((day) => monthOf(day.date) === month));
  const previousLowest = lowestIn(addMonths(monthOf(from), -1));

  const months: ForecastMonth[] = [];
  for (const month of monthRange(monthOf(from), monthOf(to))) {
    const lines = events.filter((event) => monthOf(event.date) === month);
    const total = (amount: (event: ForecastEvent) => Minor) => lines.reduce((sum, event) => sum + amount(event), 0);
    const income = total((event) => (event.kind === 'scheduled' ? Math.max(event.amount, 0) : 0));
    const last = days.filter((day) => monthOf(day.date) === month).at(-1) as ForecastDay;
    const previous = months.at(-1);
    const lowest = lowestIn(month) as ForecastDay;
    const low = previous?.lowest ?? previousLowest;
    months.push({
      month,
      opening: previous?.closing ?? before.balance,
      income,
      bills: total((event) => event.amount) - income,
      unfunded: Math.max(
        total((event) => missingFrom(event) - event.catchUp),
        0,
      ),
      alreadySpent: total((event) => event.alreadySpent),
      closing: last.balance,
      setAside: last.setAside,
      lowest,
      growth: low === null || (month === monthOf(to) && to !== lastDayOf(month)) ? null : lowest.balance - low.balance,
    });
  }

  return {
    from,
    to,
    targets: input.targets,
    opening: before.balance + before.setAside,
    setAside: before.setAside,
    days,
    events,
    months,
    lowest: lowestOf(days) as ForecastDay,
    firstShortDay: days.find((day) => day.balance < 0)?.date ?? null,
    firstEmptyDay: days.find((day) => day.balance + day.setAside < 0)?.date ?? null,
    shortPayments: events.filter((event) => event.amount < 0 && event.balance < 0),
    previousLowest,
  };
}

/** What a target asked for that the budget didn't have for it. */
const missingFrom = ({ target, funded }: Pick<ForecastEvent, 'target' | 'funded'>): Minor =>
  target === null ? 0 : -target - (funded as Minor);

/** The ledger from today to `to`, what's on hand each day, and what was already set aside before it. */
function playForward(input: ForecastInput, to: IsoDate) {
  const { today, recurring } = input;
  const planned = plan(input, to);

  // The budget as it plays out: what's assigned, and what's been spent.
  const transactions = [...input.budget.transactions];
  const assignments = [...input.budget.assignments];
  const budget: BudgetInput = { ...input.budget, transactions, assignments };
  const paid = new Map<string, IsoDate[]>();
  for (const match of input.matches) {
    if (match.recurringId !== null) paid.set(match.recurringId, [...(paid.get(match.recurringId) ?? []), match.date]);
  }
  // Each category as it stands. Worked out again only when the month or what's assigned changes, as spending only takes from what's there.
  let standing: { month: Month; lines: Map<string, BudgetCategoryLine> } | null = null;
  const lines = (month: Month) => {
    if (standing?.month !== month) {
      const groups = computeBudget(budget, month).groups;
      standing = { month, lines: new Map(groups.flatMap((group) => group.categories.map((line) => [line.id, line]))) };
    }
    return standing.lines;
  };
  const assign = (more: BudgetInput['assignments']) => {
    assignments.push(...more);
    standing = null;
  };
  const spend = (date: IsoDate, categoryId: string | null, amount: Minor) => {
    transactions.push({ date, amount, categoryId });
    const line = categoryId === null ? undefined : lines(monthOf(date)).get(categoryId);
    if (line) line.available += amount;
  };

  let next = 0;
  /** What a category's scheduled payments still to come this month need. */
  const stillDue = (categoryId: string, month: Month): Minor => {
    let due = 0;
    for (let index = next; index < planned.length && monthOf((planned[index] as Planned).date) === month; index++) {
      for (const part of (planned[index] as Planned).parts) if (part.categoryId === categoryId) due += Math.max(-part.amount, 0);
    }
    return due;
  };

  // What's been put away in each category for its longer target, and so has left the money on hand.
  const putAway = startingPutAway(budget, today, (categoryId) => stillDue(categoryId, monthOf(today)));
  const setAside = () => [...putAway.values()].reduce((total, amount) => total + amount, 0);
  const saved = setAside();
  const past = pastDays(input, saved, longHeld(budget, addMonths(monthOf(today), -1)));
  let onHand = input.opening - saved;
  const spentEarly = spentAhead(budget, today);

  const events: ForecastEvent[] = [];
  const enter = (line: Line) => {
    onHand += line.amount;
    events.push({ ...line, balance: onHand, setAside: setAside() });
  };

  /** What a category has that hasn't been put away, less what its payments need; negative when some has been taken back. */
  const toPutAway = (line: BudgetCategoryLine, month: Month): Minor => {
    const more = Math.max(line.available, 0) - (putAway.get(line.id) ?? 0);
    return more > 0 ? Math.max(more - stillDue(line.id, month), 0) : more;
  };
  /** Takes a payment from a category: this month's money first, then what's been put away. Returns how much of it that paid. */
  const takeFrom = (categoryId: string | null, amount: Minor, month: Month): Minor => {
    const held = categoryId === null ? 0 : (putAway.get(categoryId) ?? 0);
    if (held === 0) return 0;
    const { available } = lines(month).get(categoryId as string) as BudgetCategoryLine;
    const used = Math.min(held, Math.max(amount - (Math.max(available, 0) - held), 0));
    putAway.set(categoryId as string, held - used);
    return used;
  };

  // What this month's shares have been short so far.
  const missed = new Map<string, Minor>();
  /** Shares out Ready to Assign. Shares of longer targets whose day has gone are put away at once. */
  const shareOut = (date: IsoDate) => {
    assign(autoBudget({ budget, schedules: recurring, paid, today: date }).assignments);
    const month = monthOf(date);
    for (const line of lines(month).values()) {
      const day = line.targetRule && !isShortTarget(line.targetRule) ? shareDate(line.targetRule, month) : null;
      const amount = toPutAway(line, month);
      if (amount === 0 || (amount > 0 && (line.hidden || day === null || day >= date))) continue;
      const catchUp = Math.min(missed.get(line.id) ?? 0, Math.max(amount, 0));
      missed.set(line.id, (missed.get(line.id) ?? 0) - catchUp);
      putAway.set(line.id, (putAway.get(line.id) ?? 0) + amount);
      enter({ ...saving(date, line), amount: -amount, late: amount > 0, catchUp });
    }
  };
  shareOut(today);

  const days: ForecastDay[] = [];
  for (let date = today; date <= to; date = addDays(date, 1)) {
    const month = monthOf(date);
    if (date.endsWith('-01')) missed.clear();
    while (planned[next]?.date === date) {
      const item = planned[next++] as Planned;
      const categoryId = item.categoryId as string;
      if (item.kind === 'scheduled') {
        const recurringId = item.recurringId as string;
        paid.set(recurringId, [...(paid.get(recurringId) ?? []), item.expected]);
        let fromSetAside = 0;
        for (const part of item.parts) {
          if (part.amount < 0) fromSetAside += takeFrom(part.categoryId, -part.amount, month);
          spend(date, part.categoryId ?? (part.amount > 0 ? INCOME_CATEGORY_ID : null), part.amount);
        }
        const amount = item.amount + fromSetAside;
        if (amount !== 0 || fromSetAside === 0) {
          enter({
            ...blank,
            date,
            name: item.name,
            kind: 'scheduled',
            recurringId,
            categoryId: item.categoryId,
            late: item.expected < date,
            amount,
            fromSetAside,
          });
        }
        // Once the day's money is all in, it's shared out.
        const following = planned[next];
        if (item.amount > 0 && !(following?.date === date && following.amount > 0)) shareOut(date);
        continue;
      }

      // Every category with a target is in the budget, in its group.
      const line = lines(month).get(categoryId) as BudgetCategoryLine;
      if (item.kind === 'final') {
        // The last share went first, on the same day.
        const held = putAway.get(categoryId) as Minor;
        const used = Math.min(held, -item.amount);
        putAway.set(categoryId, held - used);
        spend(date, categoryId, -used);
      } else if (item.kind === 'share') {
        const asked = line.target as Minor;
        const funded = Math.min(asked, Math.max(line.targetFunded, 0));
        const missing = asked - funded;
        // Spent in full, what's missing is found from the next money in.
        const found = input.targets === 'full' ? missing : 0;
        if (found > 0) assign([{ month, categoryId, amount: found }]);
        else missed.set(categoryId, missing);
        // What was found is all for this, so it's added to what the category had before it.
        const amount = toPutAway(line, month) + found;
        putAway.set(categoryId, (putAway.get(categoryId) ?? 0) + amount);
        if (amount !== 0 || missing > 0) enter({ ...saving(date, line), amount: 0 - amount, target: 0 - asked, funded });
      } else {
        const funded = Math.min(-item.amount, Math.max(line.available, 0));
        const missing = -item.amount - funded;
        let alreadySpent: Minor = 0;
        if (month === monthOf(today)) {
          const early = spentEarly.get(categoryId) as Minor;
          alreadySpent = Math.min(missing, early);
          spentEarly.set(categoryId, early - alreadySpent);
        }
        const spent = input.targets === 'funded' ? funded : -item.amount;
        const fromSetAside = takeFrom(categoryId, spent, month);
        spend(date, categoryId, -spent);
        enter({
          ...blank,
          date,
          name: item.name,
          kind: 'target',
          categoryId,
          amount: 0 - (spent - fromSetAside),
          target: item.amount,
          funded,
          alreadySpent,
          fromSetAside,
        });
      }
    }
    days.push({ date, balance: onHand, setAside: setAside() });
  }
  return { events, days, saved, past };
}

const blank = { recurringId: null, late: false, target: null, funded: null, alreadySpent: 0, catchUp: 0, fromSetAside: 0 };

const saving = (date: IsoDate, line: BudgetCategoryLine) => ({
  ...blank,
  date,
  name: line.name,
  kind: 'saving' as const,
  categoryId: line.id,
});

/** Everything due from today to `to`, in order. */
function plan(input: ForecastInput, to: IsoDate): Planned[] {
  const { today, recurring, budget } = input;
  const thisMonth = monthOf(today);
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
      planned.push({
        date: date < today ? today : date,
        expected: date,
        parts: shares(schedule, payment) as Planned['parts'],
        name: schedule.name,
        amount,
        kind: 'scheduled',
        recurringId: schedule.id,
        categoryId: schedule.categoryId,
      });
    }
  }

  for (const month of monthRange(thisMonth, monthOf(to))) {
    const start = month === thisMonth ? today : `${month}-01`;
    const end = [lastDayOf(month), to].sort()[0] as IsoDate;
    for (const category of budget.categories) {
      const rule = category.hidden ? null : ruleIn(budget, category.id, month);
      if (rule === null) continue;
      const add = (kind: Planned['kind'], date: IsoDate) =>
        planned.push({
          date,
          expected: date,
          parts: [],
          name: category.name,
          amount: -rule.amount,
          kind,
          recurringId: null,
          categoryId: category.id,
        });
      const long = !isShortTarget(rule);
      const share = long ? shareDate(rule, month) : null;
      if (share !== null && share >= start && share <= end) add('share', share);
      // Its schedules are its spending, whenever they fall: money set aside now may be for a bill next month.
      // Once they've finished, or without a date to go by, its target is.
      if (month <= monthOf(scheduledUntil.get(category.id) ?? '')) continue;
      // Snoozed, a short target isn't due this month; a longer one still is.
      if (!long && isSnoozed(budget.snoozes, category.id, month)) continue;
      for (const date of targetDates(rule, start, end)) add(long ? 'final' : 'target', date);
    }
  }
  // By name last, so the order is the same each time.
  return planned.sort((a, b) => a.date.localeCompare(b.date) || rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** What a category's target asks for in a month, or null without one. */
function ruleIn(budget: BudgetInput, categoryId: string, month: Month): TargetRule | null {
  const set = targetIn(budget.targets, categoryId, month);
  return set?.amount == null ? null : ruleOf({ ...set, amount: set.amount });
}

/** The categories saving for a longer target in a month that have something in them. */
const longLines = (budget: BudgetInput, month: Month): BudgetCategoryLine[] =>
  computeBudget(budget, month)
    .groups.flatMap((group) => group.categories)
    .filter((line) => line.targetRule !== null && !isShortTarget(line.targetRule) && line.available > 0);

/** What categories saving for longer targets hold in a month. */
const longHeld = (budget: BudgetInput, month: Month): Minor => longLines(budget, month).reduce((total, line) => total + line.available, 0);

/**
 * What's already been put away for longer targets: all their categories have,
 * but for this month's share when its day is still to come, and what this
 * month's payments need of what was assigned this month.
 */
function startingPutAway(budget: BudgetInput, today: IsoDate, stillDue: (categoryId: string) => Minor): Map<string, Minor> {
  const month = monthOf(today);
  return new Map(
    longLines(budget, month).map((line) => {
      const day = line.hidden ? null : shareDate(line.targetRule as TargetRule, month);
      const assigned = Math.max(line.assigned, 0);
      const toCome = day !== null && day >= today ? assigned : Math.min(assigned, stillDue(line.id));
      return [line.id, Math.max(line.available - toCome, 0)];
    }),
  );
}

/**
 * What each category with a target that comes round at least monthly has
 * already spent of the money for the times it's still to fall due this month:
 * what's been spent past what it asked for on the dates already gone. £150
 * spent of £40 a week, with three weeks gone, is £30 of the fourth's.
 */
function spentAhead(budget: BudgetInput, today: IsoDate): Map<string, Minor> {
  const month = monthOf(today);
  const found = new Map<string, Minor>();
  for (const line of computeBudget(budget, month).groups.flatMap((group) => group.categories)) {
    if (line.targetRule === null || !isShortTarget(line.targetRule)) continue;
    const gone = targetDates(line.targetRule, `${month}-01`, addDays(today, -1)).length;
    found.set(line.id, Math.max(-line.activity - line.targetRule.amount * gone, 0));
  }
  return found;
}

const lowestOf = (days: readonly ForecastDay[]): ForecastDay | null =>
  days.reduce<ForecastDay | null>((low, day) => (low === null || day.balance < low.balance ? day : low), null);

/**
 * What was on hand at the end of each day from the start of last month to
 * yesterday: what's in the accounts now, less what came in and went out since.
 * What was set aside is only known a month at a time, so last month's is as it
 * ended, and this month's is as it is now.
 */
function pastDays({ today, opening, recent }: ForecastInput, saved: Minor, savedLastMonth: Minor): ForecastDay[] {
  if (!recent) return [];
  const thisMonth = monthOf(today);
  const days: ForecastDay[] = [];
  for (let date = `${addMonths(thisMonth, -1)}-01`; date < today; date = addDays(date, 1)) {
    const since = recent.reduce((total, change) => (change.date > date ? total + change.amount : total), 0);
    const setAside = monthOf(date) === thisMonth ? saved : savedLastMonth;
    days.push({ date, balance: opening - since - setAside, setAside });
  }
  return days;
}
