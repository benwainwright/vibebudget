import { type BudgetGroupLine, valueFor, type BudgetCategoryLine, currentMonth, billsShort } from '@budget/core';
import { totalCashActivity } from './activity-with-cash.ts';
import { targetToGo } from './budget-groups.ts';

function withoutHidden(group: BudgetGroupLine): BudgetGroupLine {
  const categories = group.categories.filter((category) => !category.hidden);
  const total = (of: 'assigned' | 'activity' | 'available') => categories.reduce((sum, category) => sum + valueFor(category, of), 0);
  return {
    ...group,
    categories,
    assigned: total('assigned'),
    activity: total('activity'),
    cashActivity: totalCashActivity(categories),
    available: total('available'),
  };
}

const hasSomethingShown = ({ categories }: BudgetGroupLine) => categories.length === 0 || categories.some((category) => !category.hidden);

export function shownGroups(groups: BudgetGroupLine[]): BudgetGroupLine[] {
  return groups.filter((group) => hasSomethingShown(group)).map((group) => withoutHidden(group));
}

export function partlyFundedBy(category: BudgetCategoryLine, month: string): number {
  if (category.available <= 0) {
    return 0;
  }
  const toBills =
    month < currentMonth()
      ? 0
      : billsShort({ scheduled: category.scheduled, available: category.available - (category.leftoverNotCounted ?? 0) });
  return Math.max(targetToGo(category), toBills);
}
