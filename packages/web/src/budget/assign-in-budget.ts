import { type BudgetMonth, currentMonth, billsShort } from '@budget/core';

export function assignInBudget({ budget, categoryId, amount }: { budget: BudgetMonth; categoryId: string; amount: number }): BudgetMonth {
  const old = budget.groups.flatMap((group) => group.categories).find((category) => category.id === categoryId);
  if (!old) return budget;
  const delta = amount - old.assigned;
  return {
    ...budget,
    readyToAssign: budget.readyToAssign - delta,
    assigned: budget.assigned + delta,
    available: budget.available + delta,
    groups: budget.groups.map((group) =>
      group.categories.some((category) => category.id === categoryId)
        ? {
            ...group,
            assigned: group.assigned + delta,
            available: group.available + delta,
            categories: group.categories.map((category) =>
              category.id === categoryId
                ? {
                    ...category,
                    assigned: amount,
                    available: category.available + delta,
                    targetFunded: category.target === null ? category.targetFunded : category.targetFunded + delta,
                    billsShort:
                      budget.month < currentMonth()
                        ? 0
                        : billsShort({
                            scheduled: category.scheduled,
                            available: category.available + delta - (category.owedBefore ?? 0),
                            until: budget.billsUntil,
                          }),
                  }
                : category,
            ),
          }
        : group,
    ),
  };
}

export function moveInBudget(budget: BudgetMonth, move: { fromCategoryId: string; toCategoryId: string; amount: number }): BudgetMonth {
  const assigned = (id: string) => budget.groups.flatMap((group) => group.categories).find((category) => category.id === id)?.assigned ?? 0;
  const taken = assignInBudget({ budget, categoryId: move.fromCategoryId, amount: assigned(move.fromCategoryId) - move.amount });
  return assignInBudget({ budget: taken, categoryId: move.toCategoryId, amount: assigned(move.toCategoryId) + move.amount });
}
