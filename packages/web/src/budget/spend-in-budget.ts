import { type BudgetMonth, type Minor, INCOME_CATEGORY_ID } from '@budget/core';

export function spendInBudget({
  budget,
  categoryId,
  amount,
}: {
  budget: BudgetMonth;
  categoryId: string;
  amount: Minor;
}): BudgetMonth {
  if (categoryId === INCOME_CATEGORY_ID) {
    return { ...budget, readyToAssign: budget.readyToAssign + amount };
  }
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((line) =>
        line.id === categoryId
          ? { ...line, activity: line.activity + amount, available: line.available + amount }
          : line,
      ),
    })),
  };
}
