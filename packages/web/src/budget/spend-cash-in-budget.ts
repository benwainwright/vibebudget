import type { BudgetMonth, Minor } from '@budget/core';

interface SpendCashInput {
  budget: BudgetMonth;
  categoryId: string;
  amount: Minor;
}

export const spendCashInBudget = ({ budget, categoryId, amount }: SpendCashInput): BudgetMonth => ({
  ...budget,
  groups: budget.groups.map((group) => ({
    ...group,
    categories: group.categories.map((line) =>
      line.id === categoryId ? { ...line, cashActivity: (line.cashActivity ?? 0) + amount } : line,
    ),
  })),
});
