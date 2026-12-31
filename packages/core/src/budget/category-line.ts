import { requirePresent } from '#src/lookup.ts';
import type { Minor } from '#src/money.ts';
import { addMonths, type Month } from '#src/month.ts';
import { isShortTarget, isLeftoverCounted, buildTargetMonth, type TargetMonth, type TargetRule } from '#src/targets.ts';
import type { BudgetCategoryLine, Category, CategoryTarget } from '#src/types.ts';
import type { MonthBalances } from './balances.ts';
import type { Ledger } from './ledger.ts';
import { computeLikelyNeed } from './likely-need.ts';
import { computeAmountGivenUp, readAskedLessIn, isSnoozed, toRule, findTargetIn } from './target-in.ts';
import type { BudgetInput } from './types.ts';

export interface MonthView {
  input: BudgetInput;
  month: Month;
  current: Month;
  ledger: Ledger;
  balances: MonthBalances;
}

interface LikelyTargetInput {
  monthView: MonthView;
  categoryId: string;
  rule: TargetRule | null;
}

function findLikelyTarget({ monthView: { input, month, current, ledger, balances }, categoryId, rule }: LikelyTargetInput): Minor | null {
  if (rule === null || month <= current || isShortTarget(rule)) {
    return null;
  }
  return computeLikelyNeed({
    input,
    categoryId,
    month,
    current,
    history: {
      opening: Math.max(balances.opening.get(categoryId) ?? 0, 0),
      computeAssignedIn: (other) => ledger.computeAssignedIn(other, categoryId),
      activityIn: (other) => ledger.computeActivityIn(other, categoryId),
    },
  });
}

interface TargetNeedInput {
  monthView: MonthView;
  set: CategoryTarget | null;
  leftover: Minor;
}

function findTargetNeed({ monthView: { input, month, ledger }, set, leftover }: TargetNeedInput): TargetMonth | null {
  const rule = toRule(set);
  if (set === null || rule === null) {
    return null;
  }
  return buildTargetMonth({
    rule,
    setIn: set.month,
    month,
    funding: {
      computeAssignedIn: (earlier) => ledger.computeAssignedIn(earlier, set.categoryId),
      leftover,
      ...readAskedLessIn(input, set.categoryId),
    },
  });
}

type TargetFields = Pick<
  BudgetCategoryLine,
  | 'target'
  | 'targetFunded'
  | 'targetLikely'
  | 'targetProgress'
  | 'targetRule'
  | 'targetSetHere'
  | 'targetBefore'
  | 'targetSnoozed'
  | 'targetGivenUp'
>;

interface TargetFieldsInput {
  view: MonthView;
  categoryId: string;
  set: CategoryTarget | null;
  leftover: Minor;
}

const findAskedLess = ({ input, month }: MonthView, categoryId: string): Pick<BudgetCategoryLine, 'targetSnoozed' | 'targetGivenUp'> => ({
  targetSnoozed: isSnoozed({ snoozes: input.snoozes, categoryId, month }),
  targetGivenUp: computeAmountGivenUp({ givenUp: input.givenUp, categoryId, month }),
});

function buildTargetFields({ view, categoryId, set, leftover }: TargetFieldsInput): TargetFields {
  const { input, month } = view;
  const rule = toRule(set);
  const need = findTargetNeed({ monthView: view, set, leftover });
  const isSetHere = set?.month === month;
  return {
    target: need?.need ?? null,
    targetFunded: need?.funded ?? 0,
    targetLikely: findLikelyTarget({ monthView: view, categoryId, rule }),
    targetProgress: need?.progress ?? null,
    targetRule: rule,
    targetSetHere: isSetHere,
    targetBefore: isSetHere ? toRule(findTargetIn({ targets: input.targets, categoryId, month: addMonths(month, -1) })) : null,
    ...(rule === null ? { targetSnoozed: false, targetGivenUp: 0 } : findAskedLess(view, categoryId)),
  };
}

export type WithCash<Line extends { cashActivity?: Minor }> = Line & { cashActivity: Minor };

export function buildCategoryLine(view: MonthView, { id, name, hidden }: Category): WithCash<BudgetCategoryLine> {
  const { input, month, current, ledger, balances } = view;
  const available = requirePresent(balances.available.get(id));
  const assigned = ledger.computeAssignedIn(month, id);
  const activity = ledger.computeActivityIn(month, id);
  const leftover = available - assigned - activity;
  const set = findTargetIn({ targets: input.targets, categoryId: id, month });
  const isCounts = isLeftoverCounted({ rule: toRule(set), month, current, spent: ledger.computeActivityIn(current, id) < 0 });
  return {
    id,
    name,
    hidden,
    ...buildTargetFields({ view, categoryId: id, set, leftover: isCounts ? leftover : 0 }),
    assigned,
    activity,
    cashActivity: ledger.computeCashActivityIn(month, id),
    available,
    leftoverNotCounted: isCounts ? 0 : leftover,
    scheduled: [],
    billsShort: 0,
  };
}
