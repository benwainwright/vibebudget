import { type BudgetGroupLine, getValue, type BudgetCategoryLine, getCurrentMonth, computeBillsShort } from '@budget/core';
import { computeTotalCashActivity } from './activity-with-cash.ts';
import { computeTargetToGo } from './budget-groups.ts';

export type GroupTotals = Pick<BudgetGroupLine, 'assigned' | 'activity' | 'cashActivity' | 'available'>;

export interface ShownGroup extends BudgetGroupLine {
  hidden: GroupTotals;
}

function sumTotals(categories: readonly BudgetCategoryLine[]): GroupTotals {
  const sumTotal = (of: 'assigned' | 'activity' | 'available') => categories.reduce((sum, category) => sum + getValue(category, of), 0);
  return {
    assigned: sumTotal('assigned'),
    activity: sumTotal('activity'),
    cashActivity: computeTotalCashActivity(categories),
    available: sumTotal('available'),
  };
}

function withoutHidden(group: BudgetGroupLine): ShownGroup {
  const categories = group.categories.filter((category) => !category.hidden);
  return {
    ...group,
    categories,
    ...sumTotals(categories),
    hidden: sumTotals(group.categories.filter((category) => category.hidden)),
  };
}

const hasSomethingShown = ({ categories }: BudgetGroupLine) =>
  categories.length === 0 || categories.some((category) => !category.hidden || category.available !== 0);

export function listShownGroups(groups: BudgetGroupLine[]): ShownGroup[] {
  return groups.filter((group) => hasSomethingShown(group)).map((group) => withoutHidden(group));
}

export function computePartlyFundedBy(category: BudgetCategoryLine, month: string): number {
  if (category.available <= 0) {
    return 0;
  }
  const toBills =
    month < getCurrentMonth()
      ? 0
      : computeBillsShort({ scheduled: category.scheduled, available: category.available - (category.leftoverNotCounted ?? 0) });
  return Math.max(computeTargetToGo(category), toBills);
}
