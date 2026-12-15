import { computeBudget, targetIn, type BudgetInput } from './budget.ts';
import { addDays, isPaid, occurrences, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addMonths, monthOf, monthRange, type IsoDate, type Month } from './month.ts';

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
  amount: Minor;
  /** What the money is for: a scheduled payment (with its name and date) or the category's target. */
  reason: { kind: 'payment'; name: string; date: IsoDate } | { kind: 'target' };
}

export interface AutoBudgetPeriod {
  start: IsoDate;
  end: IsoDate;
  /** The month whose targets the period fills. */
  month: Month;
}

export interface AutoBudgetResult {
  /** What to add to each category in each month. */
  assignments: { month: Month; categoryId: string; amount: Minor }[];
  steps: AutoBudgetStep[];
  periods: AutoBudgetPeriod[];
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
 * Assigns Ready to Assign to categories one pay period at a time:
 *
 * 1. From today until the day before the next pay day, each unpaid scheduled
 *    payment gets enough in its category to cover it, day by day.
 * 2. Then, top to bottom, each category is topped up to its target for the
 *    period's calendar month (targets can change from month to month). A target is per calendar month, so planning
 *    next month while this one is still running means funding two targets.
 *    Money left over from last month and everything assigned in those months
 *    count towards them together. A month's scheduled payments stand in for
 *    its target when they come to more: £10 of payments and a £20 target add
 *    another £10.
 * 3. Then the next pay period, from that pay day, and so on until the money
 *    runs out.
 *
 * Without a salary, there is just one period, to the end of this month.
 */
export function autoBudget({ budget, schedules, paid, today, maxPeriods = MAX_PERIODS }: AutoBudgetInput): AutoBudgetResult {
  const startMonth = monthOf(today);
  const now = computeBudget(budget, startMonth);
  let money = Math.max(now.readyToAssign, 0);
  const opening = money;

  const ordered = now.groups.flatMap((group) => group.categories);
  const known = new Set(ordered.map((line) => line.id));
  const targetFor = (categoryId: string, month: Month) => targetIn(budget.targets, categoryId, month)?.amount ?? null;

  // What each category has to spend as the plan walks forward, what it was
  // assigned each month, and its payments each month.
  const balance = new Map<string, Minor>();
  const given = new Map<string, Minor>();
  const due = new Map<string, Minor>();
  const key = (month: Month, categoryId: string) => `${month}|${categoryId}`;
  const add = (map: Map<string, Minor>, at: string, amount: Minor) => map.set(at, (map.get(at) ?? 0) + amount);
  // Money left over from last month counts towards targets.
  const before = new Map(
    computeBudget(budget, addMonths(startMonth, -1)).groups.flatMap((group) => group.categories.map((line) => [line.id, line.available])),
  );
  const leftover = new Map<string, Minor>();
  for (const line of ordered) {
    balance.set(line.id, Math.max(line.available, 0));
    given.set(key(startMonth, line.id), line.assigned);
    leftover.set(line.id, Math.max(before.get(line.id) as Minor, 0));
  }
  const existing = new Map<string, Minor>();
  for (const assignment of budget.assignments) {
    if (assignment.month > startMonth) add(existing, key(assignment.month, assignment.categoryId), assignment.amount);
  }

  const steps: AutoBudgetStep[] = [];
  const give = (month: Month, categoryId: string, want: Minor, reason: AutoBudgetStep['reason']) => {
    const amount = Math.min(want, money);
    money -= amount;
    add(balance, categoryId, amount);
    add(given, key(month, categoryId), amount);
    steps.push({ month, categoryId, amount, reason });
  };

  // Every unpaid payment from today on, by day.
  const horizon = addDays(today, HORIZON_DAYS);
  const payments = new Map<IsoDate, { schedule: RecurringTransaction; categoryId: string }[]>();
  for (const schedule of schedules) {
    const categoryId = schedule.categoryId;
    if (schedule.amount === null || schedule.amount >= 0 || categoryId === null || !known.has(categoryId)) continue;
    for (const date of occurrences(schedule, today, horizon)) {
      if (isPaid(schedule, date, paid.get(schedule.id) ?? [])) continue;
      payments.set(date, [...(payments.get(date) ?? []), { schedule, categoryId }]);
    }
  }
  const payDays = [
    ...new Set(schedules.filter((schedule) => schedule.isSalary).flatMap((schedule) => occurrences(schedule, addDays(today, 1), horizon))),
  ].sort();

  const periods: AutoBudgetPeriod[] = [];
  let start = today;
  let walked = startMonth;
  while (money > 0 && periods.length < maxPeriods) {
    const next = payDays.find((day) => day > start);
    const end = next ? addDays(next, -1) : lastDayOfMonth(start);
    const period = { start, end, month: periodMonth(start, end) };
    periods.push(period);

    for (let day = start; day <= end && money > 0; day = addDays(day, 1)) {
      const month = monthOf(day);
      if (month !== walked) {
        // A new month: what's left carries in, plus anything already assigned to it.
        walked = month;
        for (const id of known) {
          given.set(key(month, id), existing.get(key(month, id)) ?? 0);
          balance.set(id, Math.max(balance.get(id) as Minor, 0) + (existing.get(key(month, id)) ?? 0));
        }
      }
      for (const { schedule, categoryId } of payments.get(day) ?? []) {
        const cost = -(schedule.amount as Minor);
        const short = cost - (balance.get(categoryId) as Minor);
        if (short > 0) give(month, categoryId, short, { kind: 'payment', name: schedule.name, date: day });
        add(balance, categoryId, -cost);
        add(due, key(month, categoryId), cost);
      }
    }

    for (const line of ordered) {
      const months = monthRange(startMonth, period.month);
      if (money <= 0 || line.hidden || months.every((month) => targetFor(line.id, month) === null)) continue;
      // Each calendar month from this one to the period's has its own target (or its payments, if
      // they come to more). Last month's leftovers and everything assigned in those months count
      // towards them all together.
      const need = months.reduce(
        (total, month) => total + Math.max(targetFor(line.id, month) ?? 0, due.get(key(month, line.id)) ?? 0),
        0,
      );
      const have = months.reduce((total, month) => total + (given.get(key(month, line.id)) as Minor), leftover.get(line.id) as Minor);
      if (need > have) give(period.month, line.id, need - have, { kind: 'target' });
    }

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
    assignments: [...totals.values()].filter((entry) => entry.amount > 0),
    steps: steps.filter((step) => step.amount > 0),
    periods,
    assigned: opening - money,
    left: now.readyToAssign - (opening - money),
  };
}
