import type { BudgetCategoryLine, Minor } from '@budget/core';
import { activityWithCash, totalCashActivity } from '#src/budget/activity-with-cash.ts';
import { targetToGo } from '#src/budget/budget-groups.ts';
import { overfundedBy } from '#src/budget/reset-changes.ts';

export function summarise(categories: readonly BudgetCategoryLine[]) {
  const total = (of: (category: BudgetCategoryLine) => Minor) => categories.reduce((sum, category) => sum + of(category), 0);
  const isOverfundingKnown = categories.some(({ surplus }) => surplus !== undefined);
  return {
    leftover: total((category) => category.available - category.assigned - category.activity),
    assigned: total((category) => category.assigned),
    activity: total((category) => activityWithCash(category)),
    fromCash: 0 - totalCashActivity(categories),
    available: total((category) => category.available),
    toAdd: total(targetToGo),
    overfunded: isOverfundingKnown ? total(overfundedBy) : null,
  };
}
