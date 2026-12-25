import type { BudgetCategoryLine, Minor } from '@budget/core';
import { targetToGo } from '../../budget/budget-groups.ts';

export function summarise(categories: readonly BudgetCategoryLine[]) {
  const total = (of: (category: BudgetCategoryLine) => Minor) => categories.reduce((sum, category) => sum + of(category), 0);
  return {
    leftover: total((category) => category.available - category.assigned - category.activity),
    assigned: total((category) => category.assigned),
    activity: total((category) => category.activity),
    available: total((category) => category.available),
    toAdd: total(targetToGo),
  };
}
