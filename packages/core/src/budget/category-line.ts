import { required } from '#src/lookup.ts';
import type { Minor } from '#src/money.ts';
import { addMonths, type Month } from '#src/month.ts';
import { isShortTarget, isLeftoverCounted, targetMonth, type TargetMonth, type TargetRule } from '#src/targets.ts';
import type { BudgetCategoryLine, Category, CategoryTarget } from '#src/types.ts';
import type { MonthBalances } from './balances.ts';
import type { Ledger } from './ledger.ts';
import { likelyNeed } from './likely-need.ts';
import { amountGivenUp, askedLessIn, isSnoozed, ruleFrom, targetIn } from './target-in.ts';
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

function likelyTarget({ monthView: { input, month, current, ledger, balances }, categoryId, rule }: LikelyTargetInput): Minor | null {
  if (rule === null || month <= current || isShortTarget(rule)) {
    return null;
  }
  return likelyNeed({
    input,
    categoryId,
    month,
    current,
    history: {
      opening: Math.max(balances.opening.get(categoryId) ?? 0, 0),
      assignedIn: (other) => ledger.assignedIn(other, categoryId),
      activityIn: (other) => ledger.activityIn(other, categoryId),
    },
  });
}

interface TargetNeedInput {
  monthView: MonthView;
  set: CategoryTarget | null;
  leftover: Minor;
}

function targetNeed({ monthView: { input, month, ledger }, set, leftover }: TargetNeedInput): TargetMonth | null {
  const rule = ruleFrom(set);
  if (set === null || rule === null) {
    return null;
  }
  return targetMonth({
    rule,
    setIn: set.month,
    month,
    funding: {
      assignedIn: (earlier) => ledger.assignedIn(earlier, set.categoryId),
      leftover,
      ...askedLessIn(input, set.categoryId),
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

const askedLess = ({ input, month }: MonthView, categoryId: string): Pick<BudgetCategoryLine, 'targetSnoozed' | 'targetGivenUp'> => ({
  targetSnoozed: isSnoozed({ snoozes: input.snoozes, categoryId, month }),
  targetGivenUp: amountGivenUp({ givenUp: input.givenUp, categoryId, month }),
});

function targetFields({ view, categoryId, set, leftover }: TargetFieldsInput): TargetFields {
  const { input, month } = view;
  const rule = ruleFrom(set);
  const need = targetNeed({ monthView: view, set, leftover });
  const isSetHere = set?.month === month;
  return {
    target: need?.need ?? null,
    targetFunded: need?.funded ?? 0,
    targetLikely: likelyTarget({ monthView: view, categoryId, rule }),
    targetProgress: need?.progress ?? null,
    targetRule: rule,
    targetSetHere: isSetHere,
    targetBefore: isSetHere ? ruleFrom(targetIn({ targets: input.targets, categoryId, month: addMonths(month, -1) })) : null,
    ...(rule === null ? { targetSnoozed: false, targetGivenUp: 0 } : askedLess(view, categoryId)),
  };
}

export type WithCash<Line extends { cashActivity?: Minor }> = Line & { cashActivity: Minor };

export function categoryLine(view: MonthView, { id, name, hidden }: Category): WithCash<BudgetCategoryLine> {
  const { input, month, current, ledger, balances } = view;
  const available = required(balances.available.get(id));
  const assigned = ledger.assignedIn(month, id);
  const activity = ledger.activityIn(month, id);
  const leftover = available - assigned - activity;
  const set = targetIn({ targets: input.targets, categoryId: id, month });
  const isCounts = isLeftoverCounted({ rule: ruleFrom(set), month, current, spent: ledger.activityIn(current, id) < 0 });
  return {
    id,
    name,
    hidden,
    ...targetFields({ view, categoryId: id, set, leftover: isCounts ? leftover : 0 }),
    assigned,
    activity,
    cashActivity: ledger.cashActivityIn(month, id),
    available,
    leftoverNotCounted: isCounts ? 0 : leftover,
    scheduled: [],
    billsShort: 0,
  };
}
