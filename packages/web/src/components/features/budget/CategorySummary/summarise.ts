import type { BudgetCategoryLine, Minor } from '@budget/core';
import { computeActivityWithCash, computeTotalCashActivity } from '#src/budget/activity-with-cash.ts';
import { computeTargetToGo } from '#src/budget/budget-groups.ts';
import { computeOverfundedBy } from '#src/budget/reset-changes.ts';

export function summarise(categories: readonly BudgetCategoryLine[]) {
  const sumTotal = (of: (category: BudgetCategoryLine) => Minor) => categories.reduce((sum, category) => sum + of(category), 0);
  const isOverfundingKnown = categories.some(({ surplus }) => surplus !== undefined);
  return {
    leftover: sumTotal((category) => category.available - category.assigned - category.activity),
    assigned: sumTotal((category) => category.assigned),
    activity: sumTotal((category) => computeActivityWithCash(category)),
    fromCash: 0 - computeTotalCashActivity(categories),
    available: sumTotal((category) => category.available),
    toAdd: sumTotal(computeTargetToGo),
    overfunded: isOverfundingKnown ? sumTotal(computeOverfundedBy) : null,
  };
}
