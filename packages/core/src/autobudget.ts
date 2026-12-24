import { computeBudget, isSnoozed, targetIn, type BudgetInput } from './budget.ts';
import { isShortTarget, leftoverCounts, ruleOf, targetMonth, type TargetRule } from './targets.ts';
import { LATE_DAYS, addDays, longestPeriod, type PaymentChange, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addMonths, monthOf, monthRange, type IsoDate, type Month } from './month.ts';
import { payDays as payDaysIn, payments, shares, unpaidPayments } from './payments.ts';
import type { BudgetCategoryLine } from './types.ts';

export interface AutoBudgetInput {
  budget: BudgetInput;
  schedules: readonly RecurringTransaction[];
  /** Dates of the transactions each scheduled transaction has matched, by its id. */
  paid: ReadonlyMap<string, readonly IsoDate[]>;
  today: IsoDate;
  /** How many pay periods to plan at most. */
  maxPeriods?: number;
}

export interface AutoBudgetStep {
  month: Month;
  categoryId: string;
  /** Negative when it took money back out of the category. */
  amount: Minor;
  /** What the money is for, and what the category had before. */
  reason: AutoBudgetReason;
}

/**
 * Why auto budget gave a category money, or took it back:
 *
 * - `overfunded`: its target asks for `goal` in all and it had `had` towards
 *   it, so what it could spare went back to Ready to Assign. With no target
 *   (`rule` is null), its scheduled payments still to come need `goal`, which
 *   is nothing without any.
 * - `overspend`: it was overspent this month by `overspent`. With `ahead`, a
 *   month still to come had that much less than nothing in it, as more had been
 *   taken out of it there than it had.
 * - `payment`: a scheduled payment of `cost`, `name`, is due on `date`, and
 *   the category had only `had` (after the payments before it) to pay it with.
 * - `target`: the month's target asks for `goal` by now (by `date`, for one
 *   that comes round at least monthly) and the month had only `had` towards it.
 *   Snoozed, it asks for nothing, and only gets back what had been taken out
 *   of the category this month. With a `goal` of nothing, it got back what had
 *   been taken out of a month still to come.
 */
export type AutoBudgetReason =
  | { kind: 'overfunded'; rule: TargetRule | null; goal: Minor; had: Minor }
  | { kind: 'overspend'; overspent: Minor; ahead?: true }
  | { kind: 'payment'; name: string; date: IsoDate; cost: Minor; had: Minor }
  | { kind: 'target'; date?: IsoDate; rule: TargetRule; goal: Minor; had: Minor; snoozed?: true };

export interface AutoBudgetPeriod {
  start: IsoDate;
  end: IsoDate;
  /** The month whose targets the period fills. It also funds the ones due in the days it runs into the next. */
  month: Month;
}

export interface AutoBudgetResult {
  /** What to add to each category in each month; negative to take money back. */
  assignments: { month: Month; categoryId: string; amount: Minor }[];
  steps: AutoBudgetStep[];
  periods: AutoBudgetPeriod[];
  /** The money taken back from overfunded categories. */
  freed: Minor;
  /** The money there was to share out, counting what was taken back and what covering overspending moves into this month. */
  available: Minor;
  /** The money assigned. */
  assigned: Minor;
  /** Ready to Assign that is left. */
  left: Minor;
}

/** Plans about a year ahead at most. */
const MAX_PERIODS = 12;
const HORIZON_DAYS = 400;

const lastDayOfMonth = (date: IsoDate): IsoDate => addDays(`${addMonths(monthOf(date), 1)}-01`, -1);

/** The month a period spends most of its days in; the later one on a tie. */
export function periodMonth(start: IsoDate, end: IsoDate): Month {
  const days = new Map<Month, number>();
  for (let day = start; day <= end; day = addDays(day, 1)) days.set(monthOf(day), (days.get(monthOf(day)) ?? 0) + 1);
  let best = monthOf(start);
  for (const [month, count] of days) if (count >= (days.get(best) as number)) best = month;
  return best;
}

/**
 * What each category's scheduled payments still need of the money it has this
 * month, for the categories that have any: ones due since a month before this
 * one began, or to come. Null when a payment's amount isn't known.
 *
 * That's its unpaid payments up to the end of the month, late ones included,
 * and next month's as far as the money next month has of its own (`own`)
 * doesn't cover them. The next payment of a schedule that comes round less
 * than monthly, or once, counts whenever it's due, as you could be saving up
 * for it.
 */
function paymentsNeed({ schedules, paid, today }: AutoBudgetInput, own: (categoryId: string) => Minor): Map<string, Minor | null> {
  const monthEnd = lastDayOfMonth(today);
  const nextEnd = lastDayOfMonth(addDays(monthEnd, 1));
  const totals = new Map<string, { now: Minor; next: Minor; unknown: boolean }>();
  for (const schedule of schedules) {
    const period = schedule.frequency === 'once' ? HORIZON_DAYS : longestPeriod(schedule.frequency);
    // Far enough ahead for the next one, however long that is.
    const ahead = addDays(today, Math.max(HORIZON_DAYS, period + 34));
    const goingOut = (payment: PaymentChange) =>
      shares(schedule, payment).flatMap(({ categoryId, amount }) =>
        categoryId !== null && (amount === null || amount < 0) ? [{ categoryId, cost: amount === null ? null : -amount }] : [],
      );
    for (const { categoryId } of payments(schedule, addDays(`${monthOf(today)}-01`, -LATE_DAYS), ahead).flatMap(goingOut)) {
      if (!totals.has(categoryId)) totals.set(categoryId, { now: 0, next: 0, unknown: false });
    }
    const unpaid = unpaidPayments(schedule, paid.get(schedule.id) ?? [], addDays(today, -LATE_DAYS), ahead);
    // Of the ones after next month, only the first of a schedule that comes round less than monthly.
    const soon = unpaid.filter((payment) => payment.date <= nextEnd);
    const counted = period > 31 && soon.length === 0 ? unpaid.slice(0, 1) : soon;
    for (const payment of counted) {
      for (const { categoryId, cost } of goingOut(payment)) {
        const total = totals.get(categoryId) as { now: Minor; next: Minor; unknown: boolean };
        if (cost === null) total.unknown = true;
        else if (payment.date > monthEnd && payment.date <= nextEnd) total.next += cost;
        else total.now += cost;
      }
    }
  }
  return new Map([...totals].map(([id, { now, next, unknown }]) => [id, unknown ? null : now + Math.max(next - Math.max(own(id), 0), 0)]));
}

/**
 * What each overfunded category can give back to Ready to Assign this month.
 * A category is overfunded when it has more towards its target than the
 * target asks for in all, so saving ahead for a longer target isn't.
 *
 * It only gives back money it still has, and keeps enough for its unpaid
 * scheduled payments, late ones included, due before the next pay day or by
 * the end of the month, whichever is later.
 *
 * One without a target is overfunded when it has more than its scheduled
 * payments still need (see `paymentsNeed`): a payment you've cancelled, say,
 * or one that came to less than was set aside. Without payments either, it
 * needs nothing, so it gives back all it has. It's only left alone when a
 * payment's amount isn't known, or when it has no payments and its target
 * starts in a later month. Hiding a category makes no difference.
 */
function overfunded(input: AutoBudgetInput, nextPayDay: IsoDate | undefined): (AutoBudgetStep & { reason: { kind: 'overfunded' } })[] {
  const { budget, schedules, paid, today } = input;
  const month = monthOf(today);
  const monthEnd = lastDayOfMonth(today);
  const until = nextPayDay && nextPayDay > monthEnd ? addDays(nextPayDay, -1) : monthEnd;
  const owed = new Map<string, Minor>();
  for (const schedule of schedules) {
    for (const payment of unpaidPayments(schedule, paid.get(schedule.id) ?? [], addDays(today, -LATE_DAYS), until)) {
      for (const { categoryId, amount } of shares(schedule, payment)) {
        if (categoryId !== null && amount !== null && amount < 0) owed.set(categoryId, (owed.get(categoryId) ?? 0) - amount);
      }
    }
  }
  const lines = computeBudget(budget, month).groups.flatMap((group) => group.categories);
  const now = new Map(lines.map((line) => [line.id, line.available]));
  const next = new Map(
    computeBudget(budget, addMonths(month, 1), month).groups.flatMap((group) => group.categories.map((line) => [line.id, line.available])),
  );
  // What's left over from this month is in next month's money too; overspending isn't.
  const needs = paymentsNeed(input, (id) => (next.get(id) ?? 0) - Math.max(now.get(id) ?? 0, 0));
  return lines.flatMap((line): (AutoBudgetStep & { reason: { kind: 'overfunded' } })[] => {
    // One that comes round at least monthly, snoozed, asks for nothing this month, but what's there is still for it.
    if (line.targetRule && isShortTarget(line.targetRule) && line.targetSnoozed) return [];
    if (!line.targetRule || !line.targetProgress) {
      const toStart = budget.targets.some((target) => target.categoryId === line.id && target.month > month && target.amount !== null);
      const need = needs.has(line.id) ? (needs.get(line.id) as Minor | null) : toStart ? null : 0;
      if (need === null || line.available <= need) return [];
      const reason = { kind: 'overfunded' as const, rule: null, goal: need, had: line.available };
      return [{ month, categoryId: line.id, amount: need - line.available, reason }];
    }
    const { saved, total } = line.targetProgress;
    const spare = Math.min(saved - total, line.available - (owed.get(line.id) ?? 0));
    if (spare <= 0) return [];
    const reason = { kind: 'overfunded' as const, rule: line.targetRule, goal: total, had: saved };
    return [{ month, categoryId: line.id, amount: -spare, reason }];
  });
}

/** The pay days after today, as far ahead as auto budget looks. */
const payDaysAfter = (schedules: readonly RecurringTransaction[], today: IsoDate): IsoDate[] =>
  payDaysIn(schedules, addDays(today, 1), addDays(today, HORIZON_DAYS));

/**
 * The categories new transactions have left overfunded, and what each can
 * spare: a refund, say, or a bill that came to less than was set aside for it.
 *
 * `before` is what the ledger held before them. Everything else, such as what's
 * assigned and the targets, is as it is now, so a change you make never counts,
 * nor does a category that was overfunded already.
 */
export function newlyOverfunded(
  input: AutoBudgetInput,
  before: { transactions: BudgetInput['transactions']; paid: AutoBudgetInput['paid'] },
): { categoryId: string; amount: Minor }[] {
  const [nextPayDay] = payDaysAfter(input.schedules, input.today);
  const earlier = { ...input, paid: before.paid, budget: { ...input.budget, transactions: before.transactions } };
  const already = new Set(overfunded(earlier, nextPayDay).map((step) => step.categoryId));
  return overfunded(input, nextPayDay)
    .filter((step) => !already.has(step.categoryId))
    .map((step) => ({ categoryId: step.categoryId, amount: -step.amount }));
}

/**
 * Assigns Ready to Assign to categories. First it takes back what overfunded
 * categories can spare this month (see `overfunded`). Next it covers any category that's
 * overspent this month, top to bottom, so the overspending doesn't come out of
 * next month's Ready to Assign. That money is assigned to the category this
 * month, so it counts towards the month's target. Then one pay period at a
 * time:
 *
 * 1. From today until the day before the next pay day, each unpaid scheduled
 *    payment gets enough in its category to cover it, day by day. Late ones,
 *    by up to a month, come first, as they still have to be paid.
 * 2. Then the targets of the period's calendar month, and of any month
 *    before it not yet planned (targets can change from month to month):
 *    a. From the start of the month, each time a target falls due, in date
 *       order (and top to bottom on the same day). A weekly target is funded
 *       a week at a time, so one category doesn't take the whole month's
 *       share before the others get their first week.
 *    b. Then, top to bottom, targets that come round less than monthly (or
 *       don't repeat) get this month's share of what they need.
 *    Money assigned to a category in the month counts towards its target, so
 *    a month's scheduled payments stand in for it when they come to more:
 *    £10 of payments and a £20 target add another £10. A refill target also
 *    counts what was left over from last month. For months still to come,
 *    leftover money mostly doesn't count in a category with a target (see
 *    `leftoverCounts`): each month gets money of its own. One without a
 *    target is only topped up to what its payments need, so anything it has
 *    that this month's don't need goes towards the next's. A target snoozed in the month
 *    gets nothing, though the category's scheduled payments are still funded.
 *    c. Then, when the period runs into the next month, that month's targets
 *       that come round at least monthly, each time they fall due before the
 *       next pay day. The rest of that month's wait for the next period, but
 *       these would be due before its pay came.
 * 3. Then the next pay period, from that pay day, and so on until the money
 *    runs out.
 *
 * Money taken out of a month still to come, by resetting it say, is only there
 * from that month on. So Ready to Assign doesn't show it yet, but it's shared
 * out too, to that month and the ones after it: otherwise it would turn up in
 * Ready to Assign once this month's money had been assigned. What was taken
 * out of a category that way is put back before the month's payments and
 * targets: all of it with a target, as what was saved up for it would
 * otherwise pay for them, and enough to have nothing without one.
 *
 * Without a salary, there is just one period, to the end of this month.
 */
export function autoBudget(input: AutoBudgetInput): AutoBudgetResult {
  const { schedules, paid, today, maxPeriods = MAX_PERIODS } = input;
  const startMonth = monthOf(today);
  const horizon = addDays(today, HORIZON_DAYS);
  const payDays = payDaysAfter(schedules, today);

  // Take back what overfunded categories can spare, then plan as if it had never been assigned.
  const takenBack = overfunded(input, payDays[0]);
  const freed = takenBack.reduce((total, step) => total - step.amount, 0);
  const budget: BudgetInput = { ...input.budget, assignments: [...input.budget.assignments, ...takenBack] };
  const now = computeBudget(budget, startMonth);
  const ordered = now.groups.flatMap((group) => group.categories);

  // Covering this month's overspending moves it out of next month's Ready to Assign and into this
  // month's. So what there is to share out is what Ready to Assign would be with it all covered,
  // plus the cover itself.
  const overspent = ordered.filter((line) => line.available < 0);
  const cover = overspent.reduce((total, line) => total - line.available, 0);
  const afterCover = overspent.length
    ? computeBudget(
        {
          ...budget,
          assignments: [
            ...budget.assignments,
            ...overspent.map((line) => ({ month: startMonth, categoryId: line.id, amount: -line.available })),
          ],
        },
        startMonth,
      ).readyToAssign
    : now.readyToAssign;
  const known = new Set(ordered.map((line) => line.id));

  // What each month has left to assign, from this one to the last with anything assigned. Assigning
  // in a month takes from it and every later one, and Ready to Assign is the least any of them has.
  const ahead = budget.assignments.filter((assignment) => assignment.month > startMonth && known.has(assignment.categoryId));
  const months = monthRange(
    startMonth,
    ahead.reduce((last, { month }) => (month > last ? month : last), startMonth),
  );
  const assignedBy = months.map((month) => ahead.reduce((total, each) => total + (each.month <= month ? each.amount : 0), 0));
  const most = Math.max(...assignedBy);
  const unassigned = assignedBy.map((soFar) => afterCover + cover + most - soFar);
  // Overspending there wasn't the money to cover comes out of the months after this one.
  let uncovered = 0;
  /** What can still be assigned in a month. */
  const room = (month: Month): Minor => {
    const from = Math.min(monthRange(startMonth, month).length, months.length) - 1;
    return Math.max(Math.min(...unassigned.slice(from)) - (month > startMonth ? uncovered : 0), 0);
  };
  // The last month has everything that's left, as money is there from some month on.
  const anyLeft = () => room(addMonths(months.at(-1) as Month, 1)) > 0;
  const opening = room(months.at(-1) as Month);
  let assigned = 0;

  const targetFor = (categoryId: string, month: Month): { rule: TargetRule; setIn: Month } | null => {
    const set = targetIn(budget.targets, categoryId, month);
    return set?.amount != null ? { rule: ruleOf({ ...set, amount: set.amount }), setIn: set.month } : null;
  };

  // What each category has to spend as the plan walks forward, what it was
  // assigned each month, and its payments each month.
  const balance = new Map<string, Minor>();
  const given = new Map<string, Minor>();
  // What each category had going into each month, and its scheduled payments each month.
  const opened = new Map<string, Minor>();
  const due = new Map<string, Minor>();
  const key = (month: Month, categoryId: string) => `${month}|${categoryId}`;
  const add = (map: Map<string, Minor>, at: string, amount: Minor) => map.set(at, (map.get(at) ?? 0) + amount);
  // Money left over from last month counts towards targets.
  const before = new Map(
    computeBudget(budget, addMonths(startMonth, -1)).groups.flatMap((group) => group.categories.map((line) => [line.id, line.available])),
  );
  for (const line of ordered) {
    balance.set(line.id, Math.max(line.available, 0));
    given.set(key(startMonth, line.id), line.assigned);
    opened.set(key(startMonth, line.id), Math.max(before.get(line.id) as Minor, 0));
  }
  const existing = new Map<string, Minor>();
  for (const assignment of budget.assignments) add(existing, key(assignment.month, assignment.categoryId), assignment.amount);
  const assignedIn = (month: Month, categoryId: string) =>
    month >= startMonth ? (given.get(key(month, categoryId)) as Minor) : (existing.get(key(month, categoryId)) ?? 0);

  const funding = (month: Month, categoryId: string) => ({
    assignedIn: (earlier: Month) => assignedIn(earlier, categoryId),
    leftover: opened.get(key(month, categoryId)) as Minor,
    snoozedIn: (other: Month) => isSnoozed(budget.snoozes, categoryId, other),
  });

  let walked = startMonth;
  // What each category had at the end of each month walked through.
  const closed = new Map<string, Minor>();
  /** How much of what a category ends a month with counts for the next. */
  const carried = (line: BudgetCategoryLine, from: Month, left: Minor): Minor => {
    // A new month needs money of its own: what's left over is taken to be spent by then.
    const next = targetFor(line.id, addMonths(from, 1))?.rule ?? null;
    // With no target, it only needs what its payments do, and this month's, late ones too, have been taken off.
    if (!next) return Math.max(left, 0);
    if (!leftoverCounts(next, addMonths(from, 1), startMonth, line.activity < 0)) return 0;
    // A longer target's money is taken to be spent when it falls due, as far as payments
    // and this month's spending so far don't already account for it.
    const found = isShortTarget(next) ? null : targetFor(line.id, from);
    // Refilled already, with nothing spent from it, or only now starting to be saved for.
    if (!found) return Math.max(left, 0);
    const { dates } = targetMonth(found.rule, found.setIn, from, funding(from, line.id));
    const spent = (due.get(key(from, line.id)) ?? 0) + (from === startMonth ? Math.max(-line.activity, 0) : 0);
    return Math.max(left - Math.max(found.rule.amount * dates.length - spent, 0), 0);
  };

  const lines = new Map(ordered.map((line) => [line.id, line]));
  const steps: AutoBudgetStep[] = [...takenBack];
  const give = (month: Month, categoryId: string, want: Minor, reason: AutoBudgetStep['reason']) => {
    const amount = Math.min(want, room(month));
    assigned += amount;
    months.forEach((each, index) => {
      if (each >= month || index === months.length - 1) (unassigned[index] as Minor) -= amount;
    });
    add(given, key(month, categoryId), amount);
    steps.push({ month, categoryId, amount, reason });
    // A pay period can run into the next month before the targets of the one it started in are
    // funded. Only what of that carries over is there for the later months.
    let extra = amount;
    for (let from = month; from < walked; from = addMonths(from, 1)) {
      const line = lines.get(categoryId) as BudgetCategoryLine;
      const left = closed.get(key(from, categoryId)) as Minor;
      closed.set(key(from, categoryId), left + extra);
      extra = carried(line, from, left + extra) - carried(line, from, left);
      add(opened, key(addMonths(from, 1), categoryId), extra);
    }
    add(balance, categoryId, extra);
  };

  // Cover overspending before anything else is given out. The category is then back to zero (or still short, if the money ran out).
  for (const line of ordered) {
    if (line.available >= 0) continue;
    give(startMonth, line.id, -line.available, { kind: 'overspend', overspent: -line.available });
    balance.set(line.id, 0);
  }
  uncovered = cover - assigned;

  // Every unpaid payment, by the day it needs its money: late ones need it today.
  const bills = new Map<IsoDate, { name: string; date: IsoDate; categoryId: string; cost: Minor }[]>();
  for (const schedule of schedules) {
    for (const payment of unpaidPayments(schedule, paid.get(schedule.id) ?? [], addDays(today, -LATE_DAYS), horizon)) {
      const { date } = payment;
      const day = date < today ? today : date;
      for (const { categoryId, amount } of shares(schedule, payment)) {
        if (amount === null || amount >= 0 || categoryId === null || !known.has(categoryId)) continue;
        bills.set(day, [...(bills.get(day) ?? []), { date, name: schedule.name, categoryId, cost: -amount }]);
      }
    }
  }

  // Puts back what had been taken out of a month still to come, by resetting it say. A category with a
  // target gets it all back, as its target counts on what was there; any other, enough to have nothing.
  const putBack = (month: Month) => {
    for (const { id } of ordered) {
      const had = existing.get(key(month, id)) ?? 0;
      if (had >= 0) continue;
      const rule = targetFor(id, month)?.rule;
      if (rule) {
        const snoozed = isSnoozed(budget.snoozes, id, month);
        give(month, id, -had, { kind: 'target', rule, goal: 0, had, ...(snoozed && { snoozed }) });
        continue;
      }
      const overspent = -(balance.get(id) as Minor);
      if (overspent > 0) give(month, id, overspent, { kind: 'overspend', overspent, ahead: true });
    }
  };

  /** Funds a month's targets: each time one falls due, by date, then shares of longer ones. With `until`, only the times up to that day. */
  const fundTargets = (month: Month, until?: IsoDate) => {
    const targets = ordered.flatMap((line) => {
      const found = targetFor(line.id, month);
      if (!found) return [];
      return [{ id: line.id, ...found, funding: funding(month, line.id) }];
    });
    const times = targets
      .filter(({ rule }) => isShortTarget(rule))
      .flatMap((target) =>
        targetMonth(target.rule, target.setIn, month, target.funding).dates.map((date, index) => ({ target, date, count: index + 1 })),
      )
      // A stable sort keeps the budget's order on the same day.
      .sort((a, b) => a.date.localeCompare(b.date));
    for (const { target, date, count } of times) {
      if (until !== undefined && date > until) break;
      // The first `count` times, less what the month has for them so far.
      const { funded } = targetMonth(target.rule, target.setIn, month, target.funding);
      const want = target.rule.amount * count - funded;
      if (want > 0)
        give(month, target.id, want, { kind: 'target', date, rule: target.rule, goal: target.rule.amount * count, had: funded });
    }
    if (until !== undefined) return;
    for (const target of targets) {
      // Snoozed ones ask for nothing, but get back what re-budgeting took out of them.
      const snoozed = target.funding.snoozedIn(month);
      if (isShortTarget(target.rule) && !snoozed) continue;
      const { need, funded, progress } = targetMonth(target.rule, target.setIn, month, target.funding);
      // Money just taken back from an overfunded one leaves less than nothing assigned, which isn't owed to it.
      const want = Math.min(need - funded, progress ? Math.max(progress.total - progress.saved, 0) : Infinity);
      if (want > 0)
        give(month, target.id, want, {
          kind: 'target',
          rule: target.rule,
          goal: need,
          had: funded,
          ...(snoozed && { snoozed }),
        });
    }
  };

  const periods: AutoBudgetPeriod[] = [];
  let planned = startMonth;
  let start = today;
  while (anyLeft() && periods.length < maxPeriods) {
    const next = payDays.find((day) => day > start);
    const end = next ? addDays(next, -1) : lastDayOfMonth(start);
    const period = { start, end, month: periodMonth(start, end) };
    periods.push(period);

    for (let day = start; day <= end && anyLeft(); day = addDays(day, 1)) {
      const month = monthOf(day);
      if (month !== walked) {
        // What's left carries in, as far as it counts, plus anything already assigned to it.
        for (const line of ordered) {
          const left = balance.get(line.id) as Minor;
          const carries = carried(line, walked, left);
          const already = existing.get(key(month, line.id)) ?? 0;
          closed.set(key(walked, line.id), left);
          opened.set(key(month, line.id), carries);
          given.set(key(month, line.id), already);
          balance.set(line.id, carries + already);
        }
        walked = month;
        // Before the month's bills, or its money could run out on them with savings still taken out.
        putBack(month);
      }
      for (const { name, date, categoryId, cost } of bills.get(day) ?? []) {
        const had = balance.get(categoryId) as Minor;
        const short = cost - had;
        if (short > 0) give(month, categoryId, short, { kind: 'payment', name, date, cost, had: Math.max(had, 0) });
        add(balance, categoryId, -cost);
        add(due, key(month, categoryId), cost);
      }
    }

    for (const month of monthRange(planned, period.month)) {
      fundTargets(month);
    }
    planned = addMonths(period.month, 1);
    // The next pay comes too late for targets due before it, so they come before anything it could pay for.
    if (anyLeft()) for (const month of monthRange(planned, monthOf(end))) fundTargets(month, end);

    if (!next) break;
    start = next;
  }

  const totals = new Map<string, { month: Month; categoryId: string; amount: Minor }>();
  for (const step of steps) {
    const entry = totals.get(key(step.month, step.categoryId)) ?? { month: step.month, categoryId: step.categoryId, amount: 0 };
    entry.amount += step.amount;
    totals.set(key(step.month, step.categoryId), entry);
  }
  return {
    assignments: [...totals.values()].filter((entry) => entry.amount !== 0),
    steps: steps.filter((step) => step.amount !== 0),
    periods,
    freed,
    available: opening,
    assigned,
    left: Math.min(...unassigned),
  };
}
