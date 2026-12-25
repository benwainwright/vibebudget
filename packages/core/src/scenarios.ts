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

export interface Scenario {
  id: string;
  name: string;
  overlay: ScenarioOverlay;
}

export type ScenarioTarget = ScenarioOverlay['targets'][number];
export type ScenarioPayment = ScenarioOverlay['payments'][number];

export interface ScenarioBase {
  budget: BudgetInput;
  recurring: readonly RecurringTransaction[];
}

export const EMPTY_OVERLAY: ScenarioOverlay = { targets: [], snoozes: [], payments: [], stopped: [] };

const PREFIX = 'scenario:';
export const scenarioId = (payment: Pick<ScenarioPayment, 'id'>) => `${PREFIX}${payment.id}`;

const later = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);

function layTarget(targets: readonly CategoryTarget[], { until, ...target }: ScenarioTarget): CategoryTarget[] {
  const { categoryId, month } = target;
  const after = until === null ? null : addMonths(until, 1);
  const kept = targets.filter((each) => each.categoryId !== categoryId || each.month < month || (after !== null && each.month >= after));
  const laid: CategoryTarget[] = [...kept, target];
  if (after !== null && !kept.some((each) => each.categoryId === categoryId && each.month === after)) {
    laid.push({ ...(targetIn(targets, categoryId, after) ?? { categoryId, amount: null }), month: after });
  }
  return laid;
}

const inOrder = (targets: readonly ScenarioTarget[]) => [...targets].sort((a, b) => a.month.localeCompare(b.month));

function layoverSnoozes(snoozes: readonly TargetSnooze[], laid: ScenarioOverlay['snoozes']): TargetSnooze[] {
  const isLaidOver = ({ categoryId, month }: TargetSnooze) => laid.some((each) => each.categoryId === categoryId && each.month === month);
  return [...snoozes.filter((snooze) => !isLaidOver(snooze)), ...laid.filter((snooze) => snooze.snoozed)];
}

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
  const query = boundedQuery('', later(date, today), until);
  const schedule = { id, name, frequency, categoryId, query, sortOrder: 0, amount, anchorDate: date, nextDate: null, isSalary };
  return { schedule, ownCategory };
}

const matchesOfStandIns = (matches: readonly ScheduleMatch[], added: readonly ScenarioPayment[]): ScheduleMatch[] =>
  added
    .filter((payment) => payment.recurringId !== null)
    .flatMap((payment) =>
      matches.filter((match) => match.recurringId === payment.recurringId).map((match) => ({ ...match, recurringId: scenarioId(payment) })),
    );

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

function isOnTop({ categoryId, recurringId, date, fromTarget }: ScenarioPayment, targets: readonly CategoryTarget[]): boolean {
  if (recurringId !== null) return false;
  const month = monthOf(date);
  const target =
    targetIn(targets, categoryId as string, month) ?? targets.find((each) => each.categoryId === categoryId && each.month > month);
  if (target?.amount == null) return false;
  return !fromTarget || isShortTarget(ruleOf({ ...target, amount: target.amount }));
}

export interface ScenarioCell {
  line: BudgetCategoryLine;
  target: Minor | null;
  payments: Minor;
  need: Minor;
}

export interface ScenarioMonth {
  month: Month;
  income: Minor;
  cells: Map<string, ScenarioCell>;
  other: Minor;
  needed: Minor;
}

export const paymentsIn = (schedule: RecurringTransaction, month: Month) =>
  payments(schedule, `${month}-01`, lastDayOf(month)).filter((payment) => payment.due >= startOf(schedule));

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

function targetAsk({ targetRule, targetSnoozed, targetLikely, target }: BudgetCategoryLine): Minor | null {
  if (targetRule === null) return null;
  return targetSnoozed ? 0 : (targetLikely ?? target);
}

function scenarioCell(line: BudgetCategoryLine, due: Minor): ScenarioCell {
  const target = targetAsk(line);
  const isSaving = line.targetRule !== null && !isShortTarget(line.targetRule);
  return { line, target, payments: due, need: isSaving ? (target as Minor) : Math.max(target ?? 0, due) };
}

export function scenarioMonth(base: ScenarioBase, overlay: ScenarioOverlay, month: Month, today: IsoDate): ScenarioMonth {
  const { budget, recurring } = applyScenario({ ...base, matches: [] }, overlay, today);
  const { income, out } = moneyInAndOut(recurring, month);
  const lines = linesOf(computeBudget(budget, month, monthOf(today)));
  const cells = new Map(
    lines.filter((line) => !line.id.startsWith(PREFIX)).map((line) => [line.id, scenarioCell(line, out.get(line.id) ?? 0)]),
  );
  for (const payment of overlay.payments) {
    const due = out.get(scenarioId(payment));
    if (due === undefined) continue;
    const cell = cells.get(payment.categoryId as string) as ScenarioCell;
    cells.set(cell.line.id, { ...cell, payments: cell.payments + due, need: cell.need + due });
  }
  const covered = sum(lines.map((line) => out.get(line.id) ?? 0));
  const other = sum([...out.values()]) - covered;
  return { month, income, cells, other, needed: other + sum([...cells.values()].map((cell) => cell.need)) };
}

export function setScenarioTarget(overlay: ScenarioOverlay, target: ScenarioTarget): ScenarioOverlay {
  const others = overlay.targets.filter((each) => each.categoryId !== target.categoryId || each.month !== target.month);
  return { ...overlay, targets: inOrder([...others, target]) };
}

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

const ALWAYS: IsoDate = '2000-01-01';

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

export const restoreSchedule = (overlay: ScenarioOverlay, recurringId: string): ScenarioOverlay => ({
  ...overlay,
  payments: overlay.payments.filter((payment) => payment.recurringId !== recurringId),
  stopped: overlay.stopped.filter((stop) => stop.recurringId !== recurringId),
});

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
