import { type IsoDate, addMonths, addDays, getMonthOf } from '#src/month.ts';
import type { CategoryTarget, GivenUp, TargetSnooze, Category } from '#src/types.ts';
import { type ScenarioTarget, sortByMonth, type ScenarioPayment, buildScenarioId, type ScenarioBase } from './types.ts';
import { findTargetIn, toRule } from '#src/budget/target-in.ts';
import type { ScenarioOverlay } from '#src/schemas/scenarios.ts';
import type { RecurringTransaction } from '#src/matching.ts';
import { formatBoundedQuery } from '#src/query/bounds.ts';
import type { ScheduleMatch } from '#src/scheduled.ts';
import { isShortTarget } from '#src/targets.ts';

const pickLater = (first: IsoDate, second: IsoDate): IsoDate => (first > second ? first : second);

function layTarget(targets: readonly CategoryTarget[], { until, ...target }: ScenarioTarget): CategoryTarget[] {
  const { categoryId, month } = target;
  const after = until === null ? null : addMonths(until, 1);
  const kept = targets.filter((each) => each.categoryId !== categoryId || each.month < month || (after !== null && each.month >= after));
  const laid: CategoryTarget[] = [...kept, target];

  if (after !== null && kept.every((each) => !(each.categoryId === categoryId && each.month === after))) {
    laid.push({ ...(findTargetIn({ targets, categoryId, month: after }) ?? { categoryId, amount: null }), month: after });
  }
  return laid;
}

function layTargets(budgetTargets: readonly CategoryTarget[], overlaid: readonly ScenarioTarget[]): readonly CategoryTarget[] {
  let targets = budgetTargets;
  for (const target of sortByMonth(overlaid)) {
    targets = layTarget(targets, target);
  }
  return targets;
}

function layOverSnoozes(snoozes: readonly TargetSnooze[], laid: ScenarioOverlay['snoozes']): TargetSnooze[] {
  const isLaidOver = ({ categoryId, month }: TargetSnooze) => laid.some((each) => each.categoryId === categoryId && each.month === month);
  return [...snoozes.filter((snooze) => !isLaidOver(snooze)), ...laid.filter((snooze) => snooze.snoozed)];
}

const isTargetReplaced = ({ categoryId, month }: GivenUp, overlaid: readonly ScenarioTarget[]): boolean =>
  overlaid.some((target) => target.categoryId === categoryId && target.month === month);

interface WithStopsInput {
  recurring: readonly RecurringTransaction[];
  stopped: ScenarioOverlay['stopped'];
  today: IsoDate;
}

function withStops({ recurring, stopped, today }: WithStopsInput): RecurringTransaction[] {
  const stops = new Map(stopped.map(({ recurringId, from }) => [recurringId, pickLater(from, today)]));
  return recurring.map((schedule) => {
    const from = stops.get(schedule.id);
    return from === undefined
      ? schedule
      : { ...schedule, query: formatBoundedQuery({ query: schedule.query, from: null, to: addDays(from, -1) }) };
  });
}

interface LayPaymentInput {
  payment: ScenarioPayment;
  categories: readonly Category[];
  targets: readonly CategoryTarget[];
  today: IsoDate;
}

function layPayment({ payment, categories, targets, today }: LayPaymentInput): {
  schedule: RecurringTransaction;
  ownCategory: Category | null;
} {
  const { name, amount, frequency, date, until, isSalary } = payment;
  const id = buildScenarioId(payment);
  const category = categories.find((each) => each.id === payment.categoryId);
  const ownCategory = category && amount < 0 && isOnTop(payment, targets) ? { ...category, id, name, potId: null } : null;
  const knownCategoryId = category || amount > 0 ? payment.categoryId : null;
  const categoryId = ownCategory ? id : knownCategoryId;

  const query = formatBoundedQuery({ query: '', from: pickLater(date, today), to: until });
  const schedule = { id, name, frequency, categoryId, query, sortOrder: 0, amount, anchorDate: date, nextDate: null, isSalary };
  return { schedule, ownCategory };
}

const listMatchesOfStandIns = (matches: readonly ScheduleMatch[], added: readonly ScenarioPayment[]): ScheduleMatch[] =>
  added
    .filter((payment) => payment.recurringId !== null)
    .flatMap((payment) =>
      matches
        .filter((match) => match.recurringId === payment.recurringId)
        .map((match) => ({ ...match, recurringId: buildScenarioId(payment) })),
    );

export function applyScenario<Value extends ScenarioBase & { matches: readonly ScheduleMatch[] }>({
  input,
  overlay,
  today,
}: {
  input: Value;
  overlay: ScenarioOverlay;
  today: IsoDate;
}): Value {
  const { budget, matches, recurring } = input;
  const targets = layTargets(budget.targets, overlay.targets);
  const added = overlay.payments.map((payment) => layPayment({ payment, categories: budget.categories, targets, today }));
  const ownCategories = added.flatMap(({ ownCategory }) => (ownCategory ? [ownCategory] : []));
  return {
    ...input,
    budget: {
      ...budget,
      categories: [...budget.categories, ...ownCategories],
      targets,
      ...(budget.givenUp && { givenUp: budget.givenUp.filter((each) => !isTargetReplaced(each, overlay.targets)) }),
      snoozes: layOverSnoozes(budget.snoozes ?? [], overlay.snoozes),
    },
    recurring: [...withStops({ recurring, stopped: overlay.stopped, today }), ...added.map(({ schedule }) => schedule)],
    matches: [...matches, ...listMatchesOfStandIns(matches, overlay.payments)],
  };
}

function isOnTop({ categoryId, recurringId, date, fromTarget }: ScenarioPayment, targets: readonly CategoryTarget[]): boolean {
  if (recurringId !== null || categoryId === null) {
    return false;
  }
  const month = getMonthOf(date);
  const target =
    findTargetIn({ targets, categoryId, month }) ?? targets.find((each) => each.categoryId === categoryId && each.month > month);
  const rule = toRule(target ?? null);
  return rule !== null && (!fromTarget || isShortTarget(rule));
}
