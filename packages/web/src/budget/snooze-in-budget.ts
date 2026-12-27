import type { BudgetMonth } from '@budget/core';

interface SnoozeInBudgetInput {
  budget: BudgetMonth;
  categoryId: string;
  snoozed: boolean;
}

export function snoozeInBudget({ budget, categoryId, snoozed }: SnoozeInBudgetInput): BudgetMonth {
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((category) =>
        category.id === categoryId ? { ...category, targetSnoozed: snoozed } : category,
      ),
    })),
  };
}
