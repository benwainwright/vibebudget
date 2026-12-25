import { type BudgetGroupLine, valueFor, type BudgetCategoryLine, currentMonth, billsShort } from '@budget/core';
import { targetToGo } from './budget-groups.ts';

export function shownGroups(groups: BudgetGroupLine[]): BudgetGroupLine[] {
  return groups.flatMap((group) => {
    const categories = group.categories.filter((category) => !category.hidden);
    if (categories.length === 0 && group.categories.length > 0) return [];
    const total = (of: 'assigned' | 'activity' | 'available') => categories.reduce((sum, category) => sum + valueFor(category, of), 0);
    return [{ ...group, categories, assigned: total('assigned'), activity: total('activity'), available: total('available') }];
  });
}

export function partlyFundedBy(category: BudgetCategoryLine, month: string): number {
  if (category.available <= 0) return 0;
  const toBills =
    month < currentMonth()
      ? 0
      : billsShort({ scheduled: category.scheduled, available: category.available - (category.leftoverNotCounted ?? 0) });
  return Math.max(targetToGo(category), toBills);
}
