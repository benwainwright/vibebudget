import { autoBudget } from './autobudget.ts';
import { computeBudget, isSnoozed, targetIn, type BudgetInput } from './budget.ts';
import { LATE_DAYS, addDays, longestPeriod, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { MoneyAges, type Budgeted, type Spent } from './money-age.ts';
import { addMonths, lastDayOf, monthOf, monthRange, type IsoDate, type Month } from './month.ts';
import { payments, shares, unpaidPayments } from './payments.ts';
import type { ScheduleMatch } from './scheduled.ts';
import { isShortTarget, ruleOf, shareDate, targetDates, type TargetRule } from './targets.ts';
import { INCOME_CATEGORY_ID, type BudgetCategoryLine } from './types.ts';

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
  /**
   * How much of it nothing was budgeted for by the day it's due, or isn't on
   * hand. What a target has already spent was budgeted, so isn't in this, and
   * nor is what a share makes up later in its month.
   */
  short: Minor;
  /** Money on hand once it's gone through. */
  balance: Minor;
  /** What's then set aside for longer targets. */
  setAside: Minor;
  /**
   * How many days before this the money for it was budgeted, on average, each
   * pound counting the same. Null for money in, and when nothing was budgeted.
   */
  age: number | null;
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
  /** What targets and payments asked for that the budget didn't have for them. */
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

/** A target or payment that isn't all funded. */
export type FundingGap = Pick<ForecastEvent, 'date' | 'name' | 'kind' | 'short'>;

/** The straight line that best fits what's lowest on hand in each of some months. */
export interface LowestTrend {
  /** The first and last month it's worked out from. */
  from: Month;
  to: Month;
  /** Where the line is in those two. */
  start: Minor;
  end: Minor;
  /** How much it rises each month, to the nearest pound. Negative when it falls. */
  perMonth: Minor;
}

/** How far ahead the budget has to balance, in months after this one. */
export const BALANCE_MONTHS = 12;

export interface Forecast {
  from: IsoDate;
  to: IsoDate;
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
  /** How the lowest on hand each month is moving over the whole months forecast after this one, or null with fewer than two. */
  trend: LowestTrend | null;
  /**
   * Whether the budget balances: it does when every target and payment up to
   * `to` is funded, so there are no `gaps`, and the lowest on hand each month
   * isn't falling. That's the next twelve months, whichever days are forecast.
   */
  funding: { to: IsoDate; balances: boolean; gaps: FundingGap[]; trend: LowestTrend };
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
  /**
   * Money in and out of the accounts on the budget from the start of last
   * month, which tells what was on hand each day before today.
   */
  recent?: readonly { date: IsoDate; amount: Minor }[];
  /** The days money was budgeted, as far as they're known, to tell how old it is. */
  budgeted?: readonly Budgeted[];
}

type Line = Omit<ForecastEvent, 'balance' | 'setAside' | 'age'>;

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
 *   due: as much of it as the category has by then. It isn't due in a month it's
 *   snoozed.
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
 *
 * Each payment also says how old the money for it is; see money-age.ts.
 */
export function forecast(input: ForecastInput): Forecast {
  const { today } = input;
  const to = [input.between?.to ?? lastDayOf(addMonths(monthOf(today), input.months ?? 0)), today].sort()[1] as IsoDate;
  const from = [input.between?.from ?? today, today].sort()[1] as IsoDate;
  const balancedTo = lastDayOf(addMonths(monthOf(today), BALANCE_MONTHS));
  const played = playForward(input, [to, balancedTo].sort()[1] as IsoDate);
  const { saved, past } = played;
  const ahead = played.days.filter((day) => day.date <= to);

  // The day before it starts: what's on hand going into it.
  const before =
    from === today
      ? { balance: input.opening - saved, setAside: saved }
      : (ahead[ahead.findIndex((day) => day.date === from) - 1] as ForecastDay);
  const days = ahead.filter((day) => day.date >= from);
  const events = played.events.filter((event) => event.date >= from && event.date <= to);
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
      unfunded: total((event) => event.short + event.alreadySpent),
      alreadySpent: total((event) => event.alreadySpent),
      closing: last.balance,
      setAside: last.setAside,
      lowest,
      growth: low === null || (month === monthOf(to) && to !== lastDayOf(month)) ? null : lowest.balance - low.balance,
    });
  }

  // This month is left out of the trend: its days gone by are partly estimated, and what's in it now may be all but spent.
  const nextMonth = addMonths(monthOf(today), 1);
  const wholeMonths = months.filter(({ month }) => month >= nextMonth && lastDayOf(month) <= to);
  const gaps = played.events
    .filter((event) => event.short > 0 && event.date <= balancedTo)
    .map(({ date, name, kind, short }) => ({ date, name, kind, short }));
  const trend = trendOf(
    monthRange(nextMonth, monthOf(balancedTo)).map((month) => ({
      month,
      lowest: lowestOf(played.days.filter((day) => monthOf(day.date) === month)) as ForecastDay,
    })),
  );

  return {
    from,
    to,
    opening: before.balance + before.setAside,
    setAside: before.setAside,
    days,
    events,
    months,
    lowest: lowestOf(days) as ForecastDay,
    firstShortDay: days.find((day) => day.balance < 0)?.date ?? null,
    firstEmptyDay: days.find((day) => day.balance + day.setAside < 0)?.date ?? null,
    shortPayments: events.filter((event) => event.amount < 0 && event.balance < 0),
    trend: wholeMonths.length < 2 ? null : trendOf(wholeMonths),
    funding: { to: balancedTo, balances: gaps.length === 0 && trend.perMonth >= 0, gaps, trend },
  };
}

/** The line of best fit (least squares) through the lowest on hand of two or more months in a row. */
function trendOf(months: readonly Pick<ForecastMonth, 'month' | 'lowest'>[]): LowestTrend {
  const middle = (months.length - 1) / 2;
  const mean = months.reduce((total, { lowest }) => total + lowest.balance, 0) / months.length;
  const spread = months.reduce((total, _, index) => total + (index - middle) ** 2, 0);
  const slope = months.reduce((total, { lowest }, index) => total + (index - middle) * (lowest.balance - mean), 0) / spread;
  return {
    from: (months[0] as ForecastMonth).month,
    to: (months.at(-1) as ForecastMonth).month,
    start: Math.round(mean - slope * middle),
    end: Math.round(mean + slope * middle),
    // Pennies either way are flat. Adding zero turns -0 into 0.
    perMonth: Math.round(slope / 100) * 100 + 0,
  };
}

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
  const assign = (date: IsoDate, more: BudgetInput['assignments']) => {
    assignments.push(...more);
    for (const { month, categoryId, amount } of more) ages.budget(categoryId, { month, date, amount });
    standing = null;
  };
  /** Takes money that's on hand in a category, the oldest first, for a payment on a day. */
  const use = (date: IsoDate, categoryId: string, amount: Minor): Spent => {
    const line = lines(monthOf(date)).get(categoryId);
    return ages.spend(categoryId, date, amount, Math.max(line?.available ?? 0, 0) - (putAway.get(categoryId) ?? 0));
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
  const ages = new MoneyAges(budget.assignments, input.budgeted ?? [], today);
  const setAside = () => [...putAway.values()].reduce((total, amount) => total + amount, 0);
  const saved = setAside();
  const past = pastDays(input, saved, longHeld(budget, addMonths(monthOf(today), -1)));
  let onHand = input.opening - saved;
  const spentEarly = spentAhead(budget, today);

  const events: ForecastEvent[] = [];
  const enter = (line: Line, ...spent: Spent[]) => {
    onHand += line.amount;
    // What isn't on hand isn't there for it, whatever was budgeted.
    const short = Math.max(line.short, Math.min(-line.amount, -onHand));
    events.push({ ...line, short, balance: onHand, setAside: setAside(), age: averageAge(spent) });
  };

  /** What a category has that hasn't been put away, less what its payments need; negative when some has been taken back. */
  const toPutAway = (line: BudgetCategoryLine, month: Month): Minor => {
    const more = Math.max(line.available, 0) - (putAway.get(line.id) ?? 0);
    return more > 0 ? Math.max(more - stillDue(line.id, month), 0) : more;
  };
  /** How much of a payment comes from what's been put away, as this month's money goes first. */
  const heldFor = (categoryId: string, amount: Minor, month: Month): Minor => {
    const held = putAway.get(categoryId) ?? 0;
    if (held === 0) return 0;
    const { available } = lines(month).get(categoryId) as BudgetCategoryLine;
    return Math.min(held, Math.max(amount - (Math.max(available, 0) - held), 0));
  };
  const takeHeld = (categoryId: string, amount: Minor) => putAway.set(categoryId, (putAway.get(categoryId) ?? 0) - amount);

  // What this month's shares have been short so far.
  const missed = new Map<string, Minor>();
  /** Shares out Ready to Assign. Shares of longer targets whose day has gone are put away at once. */
  const shareOut = (date: IsoDate) => {
    assign(date, autoBudget({ budget, schedules: recurring, paid, today: date }).assignments);
    const month = monthOf(date);
    for (const line of lines(month).values()) {
      const day = line.targetRule && !isShortTarget(line.targetRule) ? shareDate(line.targetRule, month) : null;
      const amount = toPutAway(line, month);
      if (amount === 0 || (amount > 0 && (day === null || day >= date))) continue;
      const catchUp = Math.min(missed.get(line.id) ?? 0, Math.max(amount, 0));
      missed.set(line.id, (missed.get(line.id) ?? 0) - catchUp);
      if (catchUp > 0) {
        const share = events.findLast(
          (event) => event.kind === 'saving' && event.categoryId === line.id && event.short > 0,
        ) as ForecastEvent;
        share.short -= catchUp;
      }
      const spent = use(date, line.id, amount);
      putAway.set(line.id, (putAway.get(line.id) ?? 0) + amount);
      enter({ ...saving(date, line), amount: -amount, late: amount > 0, catchUp }, spent);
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
        const spent: Spent[] = [];
        let short: Minor = 0;
        for (const part of item.parts) {
          if (part.amount < 0 && part.categoryId !== null) {
            const line = lines(month).get(part.categoryId);
            if (line) short += Math.max(-part.amount - Math.max(line.available, 0), 0);
            const held = heldFor(part.categoryId, -part.amount, month);
            spent.push(use(date, part.categoryId, -part.amount - held));
            takeHeld(part.categoryId, held);
            fromSetAside += held;
          }
          spend(date, part.categoryId ?? (part.amount > 0 ? INCOME_CATEGORY_ID : null), part.amount);
        }
        const amount = item.amount + fromSetAside;
        if (amount !== 0 || fromSetAside === 0) {
          const late = item.expected < date;
          const { name, categoryId } = item;
          enter({ ...blank, date, name, kind: 'scheduled', recurringId, categoryId, late, amount, fromSetAside, short }, ...spent);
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
        missed.set(categoryId, missing);
        const amount = toPutAway(line, month);
        const spent = use(date, categoryId, amount);
        putAway.set(categoryId, (putAway.get(categoryId) ?? 0) + amount);
        if (amount !== 0 || missing > 0) {
          enter({ ...saving(date, line), amount: 0 - amount, target: 0 - asked, funded, short: missing }, spent);
        }
      } else {
        const funded = Math.min(-item.amount, Math.max(line.available, 0));
        const missing = -item.amount - funded;
        let alreadySpent: Minor = 0;
        if (month === monthOf(today)) {
          const early = spentEarly.get(categoryId) as Minor;
          alreadySpent = Math.min(missing, early);
          spentEarly.set(categoryId, early - alreadySpent);
        }
        const fromSetAside = heldFor(categoryId, funded, month);
        const amount = funded - fromSetAside;
        const spent = use(date, categoryId, amount);
        takeHeld(categoryId, fromSetAside);
        spend(date, categoryId, -funded);
        const { name, amount: target } = item;
        enter(
          {
            ...blank,
            date,
            name,
            kind: 'target',
            categoryId,
            amount: 0 - amount,
            target,
            funded,
            alreadySpent,
            fromSetAside,
            short: missing - alreadySpent,
          },
          spent,
        );
      }
    }
    days.push({ date, balance: onHand, setAside: setAside() });
  }
  return { events, days, saved, past };
}

/** How old the money for a payment was, however many categories it came from. */
const averageAge = (spent: readonly Spent[]): number | null => {
  const amount = spent.reduce((total, part) => total + part.amount, 0);
  return amount === 0 ? null : Math.round(spent.reduce((total, part) => total + part.pennyDays, 0) / amount);
};

const blank = { recurringId: null, late: false, target: null, funded: null, alreadySpent: 0, catchUp: 0, fromSetAside: 0, short: 0 };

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
      const rule = ruleIn(budget, category.id, month);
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
      const day = shareDate(line.targetRule as TargetRule, month);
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
