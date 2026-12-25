import { computeBudget, isSnoozed, linesOf, targetIn, type BudgetInput } from './budget/index.ts';
import { longestPeriod, toleranceDays, type RecurringTransaction } from './matching.ts';
import { addToTotal } from './collections.ts';
import { sum, type Minor } from './money.ts';
import { addDays, addMonths, lastDayOf, monthOf, type IsoDate, type Month } from './month.ts';
import { payments, shares, startOf } from './payments.ts';
import { boundedQuery } from './query/index.ts';
import type { ScheduleMatch } from './scheduled.ts';
import type { ScenarioOverlay } from './schemas.ts';
import { isShortTarget, ruleOf } from './targets.ts';
import type { BudgetCategoryLine, Category, CategoryTarget, TargetSnooze } from './types.ts';
import { SHORTEST_MONTH_DAYS } from './units.ts';

/**
 * A "what if": changes laid over the budget to forecast with. They're only
 * ever put on a copy of it, so nothing in the budget itself changes, and only
 * for this month and later ones.
 */
export interface Scenario {
  id: string;
  name: string;
  overlay: ScenarioOverlay;
}

export type ScenarioTarget = ScenarioOverlay['targets'][number];
export type ScenarioPayment = ScenarioOverlay['payments'][number];

/** The parts of the budget that a scenario changes. */
export interface ScenarioBase {
  budget: BudgetInput;
  recurring: readonly RecurringTransaction[];
}

export const EMPTY_OVERLAY: ScenarioOverlay = { targets: [], snoozes: [], payments: [], stopped: [] };

const PREFIX = 'scenario:';
/** The id of the schedule a scenario's payment becomes, and of its category when it has one to itself. */
export const scenarioId = (payment: Pick<ScenarioPayment, 'id'>) => `${PREFIX}${payment.id}`;

const later = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);

/** Lays one target over the others: it takes the place of any the category has from its month on, or up to `until`. */
function layTarget(targets: readonly CategoryTarget[], { until, ...target }: ScenarioTarget): CategoryTarget[] {
  const { categoryId, month } = target;
  const after = until === null ? null : addMonths(until, 1);
  const kept = targets.filter((each) => each.categoryId !== categoryId || each.month < month || (after !== null && each.month >= after));
  const laid: CategoryTarget[] = [...kept, target];
  // Then it goes back to what it would have been.
  if (after !== null && !kept.some((each) => each.categoryId === categoryId && each.month === after)) {
    laid.push({ ...(targetIn(targets, categoryId, after) ?? { categoryId, amount: null }), month: after });
  }
  return laid;
}

const inOrder = (targets: readonly ScenarioTarget[]) => [...targets].sort((a, b) => a.month.localeCompare(b.month));

/** The budget's snoozes, with the scenario's in place of any it has for the same category and month. */
function layoverSnoozes(snoozes: readonly TargetSnooze[], laid: ScenarioOverlay['snoozes']): TargetSnooze[] {
  const isLaidOver = ({ categoryId, month }: TargetSnooze) => laid.some((each) => each.categoryId === categoryId && each.month === month);
  return [...snoozes.filter((snooze) => !isLaidOver(snooze)), ...laid.filter((snooze) => snooze.snoozed)];
}

/** The budget's schedules, with those the scenario stops ending then, but never before today. */
function withStops(
  recurring: readonly RecurringTransaction[],
  stopped: ScenarioOverlay['stopped'],
  today: IsoDate,
): RecurringTransaction[] {
  const stops = new Map(stopped.map(({ recurringId, from }) => [recurringId, later(from, today)]));
  return recurring.map((schedule) => {
    const from = stops.get(schedule.id);
    return from === undefined ? schedule : { ...schedule, query: boundedQuery(schedule.query, null, addDays(from, -1)) };
  });
}

/** The schedule a scenario's payment becomes, and the category it gets to itself when it's on top of a target. */
function layPayment(
  payment: ScenarioPayment,
  categories: readonly Category[],
  targets: readonly CategoryTarget[],
  today: IsoDate,
): { schedule: RecurringTransaction; ownCategory: Category | null } {
  const { name, amount, frequency, date, until, isSalary } = payment;
  const id = scenarioId(payment);
  const category = categories.find((each) => each.id === payment.categoryId);
  const ownCategory = category && amount < 0 && isOnTop(payment, targets) ? { ...category, id, name, potId: null } : null;
  const categoryId = ownCategory ? id : category || amount > 0 ? payment.categoryId : null;
  // None from before today: those would look late.
  const query = boundedQuery('', later(date, today), until);
  const schedule = { id, name, frequency, categoryId, query, sortOrder: 0, amount, anchorDate: date, nextDate: null, isSalary };
  return { schedule, ownCategory };
}

/** What has paid a schedule already has paid what stands in for it too. */
const matchesOfStandIns = (matches: readonly ScheduleMatch[], added: readonly ScenarioPayment[]): ScheduleMatch[] =>
  added
    .filter((payment) => payment.recurringId !== null)
    .flatMap((payment) =>
      matches.filter((match) => match.recurringId === payment.recurringId).map((match) => ({ ...match, recurringId: scenarioId(payment) })),
    );

/**
 * The budget and schedules as a scenario has them.
 *
 * - A target it sets takes over from its month on, from any the budget sets
 *   later too, until the scenario's own next one for the category.
 * - A schedule it stops keeps its payments from before then. Nothing before
 *   today changes, so one that's late is still expected.
 * - A payment it adds to a category with a target comes on top of what the
 *   target asks for. To auto budget and the forecast, a category's schedules
 *   are all it spends, so £40 a month added to £400 of groceries would take
 *   the £400's place: instead it gets a category to itself, beside its own.
 *   One that's what a longer target is saving for (`fromTarget`) is paid with
 *   that, as the budget's own schedules are.
 */
export function applyScenario<T extends ScenarioBase & { matches: readonly ScheduleMatch[] }>(
  input: T,
  overlay: ScenarioOverlay,
  today: IsoDate,
): T {
  const { budget, matches, recurring } = input;
  const targets = inOrder(overlay.targets).reduce<CategoryTarget[]>(layTarget, [...budget.targets]);
  const added = overlay.payments.map((payment) => layPayment(payment, budget.categories, targets, today));
  const ownCategories = added.flatMap(({ ownCategory }) => (ownCategory ? [ownCategory] : []));
  return {
    ...input,
    budget: {
      ...budget,
      categories: [...budget.categories, ...ownCategories],
      targets,
      snoozes: layoverSnoozes(budget.snoozes ?? [], overlay.snoozes),
    },
    recurring: [...withStops(recurring, overlay.stopped, today), ...added.map(({ schedule }) => schedule)],
    matches: [...matches, ...matchesOfStandIns(matches, overlay.payments)],
  };
}

/** Whether a payment a scenario adds comes on top of its category's target. */
function isOnTop({ categoryId, recurringId, date, fromTarget }: ScenarioPayment, targets: readonly CategoryTarget[]): boolean {
  // One that stands in for a schedule is paid for as that was.
  if (recurringId !== null) return false;
  const month = monthOf(date);
  const target =
    targetIn(targets, categoryId as string, month) ?? targets.find((each) => each.categoryId === categoryId && each.month > month);
  if (target?.amount == null) return false;
  return !fromTarget || isShortTarget(ruleOf({ ...target, amount: target.amount }));
}

/** What a category needs in a month: its target, and the payments out of it. */
export interface ScenarioCell {
  line: BudgetCategoryLine;
  /** What its target asks for that month, or null without one. */
  target: Minor | null;
  /** What's to be paid from it. */
  payments: Minor;
  /** What the month has to find for it in all. */
  need: Minor;
}

export interface ScenarioMonth {
  month: Month;
  income: Minor;
  /** Every category, by id. Hidden ones too, as they need money like any other. */
  cells: Map<string, ScenarioCell>;
  /** What payments without a category come to. */
  other: Minor;
  /** What the month has to find for everything. */
  needed: Minor;
}

/** Payments due in a month, from a schedule's first day on. */
export const paymentsIn = (schedule: RecurringTransaction, month: Month) =>
  payments(schedule, `${month}-01`, lastDayOf(month)).filter((payment) => payment.due >= startOf(schedule));

/** What a month's payments bring in, and what they take from each category, under null for those without one. */
function moneyInAndOut(recurring: readonly RecurringTransaction[], month: Month): { income: Minor; out: Map<string | null, Minor> } {
  const out = new Map<string | null, Minor>();
  let income: Minor = 0;
  for (const schedule of recurring) {
    for (const { categoryId, amount } of paymentsIn(schedule, month).flatMap((payment) => shares(schedule, payment))) {
      if (amount !== null && amount > 0) income += amount;
      else addToTotal(out, categoryId, -(amount ?? 0));
    }
  }
  return { income, out };
}

/** What a category's target asks for in a month: nothing snoozed, and what it's likely to by then in a month still to come. */
function targetAsk({ targetRule, targetSnoozed, targetLikely, target }: BudgetCategoryLine): Minor | null {
  if (targetRule === null) return null;
  return targetSnoozed ? 0 : (targetLikely ?? target);
}

function scenarioCell(line: BudgetCategoryLine, due: Minor): ScenarioCell {
  const target = targetAsk(line);
  const isSaving = line.targetRule !== null && !isShortTarget(line.targetRule);
  return { line, target, payments: due, need: isSaving ? (target as Minor) : Math.max(target ?? 0, due) };
}

/**
 * What a month asks for, category by category, with a scenario or without.
 *
 * As in auto budget, payments out of a category count towards its target, so
 * it needs whichever comes to more. A longer target is saved up for, so its
 * month only needs a share of it, and what it's for is paid with that. What a
 * scenario adds on top of a target is on top here too.
 */
export function scenarioMonth(base: ScenarioBase, overlay: ScenarioOverlay, month: Month, today: IsoDate): ScenarioMonth {
  const { budget, recurring } = applyScenario({ ...base, matches: [] }, overlay, today);
  const { income, out } = moneyInAndOut(recurring, month);
  const lines = linesOf(computeBudget(budget, month, monthOf(today)));
  const cells = new Map(
    lines.filter((line) => !line.id.startsWith(PREFIX)).map((line) => [line.id, scenarioCell(line, out.get(line.id) ?? 0)]),
  );
  // What's on top of a target goes with its category.
  for (const payment of overlay.payments) {
    const due = out.get(scenarioId(payment));
    if (due === undefined) continue;
    // Only one with a category can be on top of its target.
    const cell = cells.get(payment.categoryId as string) as ScenarioCell;
    cells.set(cell.line.id, { ...cell, payments: cell.payments + due, need: cell.need + due });
  }
  const covered = sum(lines.map((line) => out.get(line.id) ?? 0));
  const other = sum([...out.values()]) - covered;
  return { month, income, cells, other, needed: other + sum([...cells.values()].map((cell) => cell.need)) };
}

/** Sets a category's target from its month on, or takes back what the scenario set for that month. */
export function setScenarioTarget(overlay: ScenarioOverlay, target: ScenarioTarget): ScenarioOverlay {
  const others = overlay.targets.filter((each) => each.categoryId !== target.categoryId || each.month !== target.month);
  return { ...overlay, targets: inOrder([...others, target]) };
}

/** The scenario's own target that a category has in a month, or null when it's the budget's. */
export function scenarioTargetIn(overlay: ScenarioOverlay, categoryId: string, month: Month): ScenarioTarget | null {
  const own = overlay.targets.filter(
    (target) => target.categoryId === categoryId && target.month <= month && (target.until === null || target.until >= month),
  );
  return inOrder(own).at(-1) ?? null;
}

export const removeScenarioTarget = (overlay: ScenarioOverlay, target: ScenarioTarget): ScenarioOverlay => ({
  ...overlay,
  targets: overlay.targets.filter((each) => each !== target),
});

/** Snoozes a target in a month, or wakes it. Nothing's kept for one that's as the budget has it. */
export function setScenarioSnooze(
  overlay: ScenarioOverlay,
  budget: BudgetInput,
  categoryId: string,
  month: Month,
  snoozed: boolean,
): ScenarioOverlay {
  const others = overlay.snoozes.filter((each) => each.categoryId !== categoryId || each.month !== month);
  const asIs = isSnoozed(budget.snoozes, categoryId, month) === snoozed;
  return { ...overlay, snoozes: asIs ? others : [...others, { categoryId, month, snoozed }] };
}

/** Earlier than any payment, to stop a schedule altogether. */
const ALWAYS: IsoDate = '2000-01-01';

/** Stops one of the budget's schedules: from a month on, or altogether for a one-off or without a month. */
export function stopSchedule(
  overlay: ScenarioOverlay,
  schedule: Pick<RecurringTransaction, 'id' | 'frequency'>,
  month: Month | null,
): ScenarioOverlay {
  const from = month === null || schedule.frequency === 'once' ? ALWAYS : `${month}-01`;
  return {
    ...overlay,
    payments: overlay.payments.filter((payment) => payment.recurringId !== schedule.id),
    stopped: [...overlay.stopped.filter((stop) => stop.recurringId !== schedule.id), { recurringId: schedule.id, from }],
  };
}

/** Puts one of the budget's schedules back as it is there. */
export const restoreSchedule = (overlay: ScenarioOverlay, recurringId: string): ScenarioOverlay => ({
  ...overlay,
  payments: overlay.payments.filter((payment) => payment.recurringId !== recurringId),
  stopped: overlay.stopped.filter((stop) => stop.recurringId !== recurringId),
});

/**
 * Adds a payment or changes one the scenario has. One that stands in for a
 * schedule stops it: from the first payment the new one takes the place of,
 * or from the `month` it was changed in if that's earlier, as it may have
 * been put back to a later date.
 */
export function savePayment(
  overlay: ScenarioOverlay,
  payment: ScenarioPayment,
  replaces: RecurringTransaction | null,
  month: Month | null,
): ScenarioOverlay {
  const known = overlay.payments.some((each) => each.id === payment.id);
  const payments = known ? overlay.payments.map((each) => (each.id === payment.id ? payment : each)) : [...overlay.payments, payment];
  if (replaces === null) return { ...overlay, payments };
  const { frequency } = replaces;
  let from = ALWAYS;
  if (frequency !== 'once') {
    from =
      longestPeriod(frequency) >= SHORTEST_MONTH_DAYS ? `${monthOf(payment.date)}-01` : addDays(payment.date, -toleranceDays(frequency));
    if (month !== null && `${month}-01` < from) from = `${month}-01`;
  }
  const stopped = [...overlay.stopped.filter((stop) => stop.recurringId !== replaces.id), { recurringId: replaces.id, from }];
  return { ...overlay, payments, stopped };
}

export const removePayment = (overlay: ScenarioOverlay, id: string): ScenarioOverlay => ({
  ...overlay,
  payments: overlay.payments.filter((payment) => payment.id !== id),
});
