import { type BudgetCategoryLine, billsShort, type BudgetMonth, currentMonth, type Minor } from '@budget/core';

interface Assignment {
  readonly budget: BudgetMonth;
  readonly categoryId: string;
  readonly amount: Minor;
}

function assignedLine(category: BudgetCategoryLine, { budget, amount }: Assignment): BudgetCategoryLine {
  const delta = amount - category.assigned;
  const available = category.available + delta;
  return {
    ...category,
    assigned: amount,
    available,
    targetFunded: category.target === null ? category.targetFunded : category.targetFunded + delta,
    ...(typeof category.surplus === 'number' && { surplus: category.surplus + delta }),
    billsShort:
      budget.month < currentMonth()
        ? 0
        : billsShort({ scheduled: category.scheduled, available: available - (category.owedBefore ?? 0), until: budget.billsUntil }),
  };
}

export function assignInBudget(assignment: Assignment): BudgetMonth {
  const { budget, categoryId, amount } = assignment;
  const isAssigned = (category: BudgetCategoryLine) => category.id === categoryId;
  const old = budget.groups.flatMap((group) => group.categories).find((category) => isAssigned(category));
  if (!old) {
    return budget;
  }
  const delta = amount - old.assigned;
  const groups = budget.groups.map((group) =>
    group.categories.some((category) => isAssigned(category))
      ? {
          ...group,
          assigned: group.assigned + delta,
          available: group.available + delta,
          categories: group.categories.map((category) => (isAssigned(category) ? assignedLine(category, assignment) : category)),
        }
      : group,
  );
  return {
    ...budget,
    readyToAssign: budget.readyToAssign - delta,
    assigned: budget.assigned + delta,
    available: budget.available + delta,
    groups,
  };
}

export function moveInBudget(budget: BudgetMonth, move: { fromCategoryId: string; toCategoryId: string; amount: Minor }): BudgetMonth {
  const assigned = (id: string) => budget.groups.flatMap((group) => group.categories).find((category) => category.id === id)?.assigned ?? 0;
  const taken = assignInBudget({ budget, categoryId: move.fromCategoryId, amount: assigned(move.fromCategoryId) - move.amount });
  return assignInBudget({ budget: taken, categoryId: move.toCategoryId, amount: assigned(move.toCategoryId) + move.amount });
}

export function assignEach(budget: BudgetMonth, amountFor: (category: BudgetCategoryLine) => Minor): BudgetMonth {
  let changed = budget;
  const categories = budget.groups.flatMap((group) => group.categories);
  for (const category of categories) {
    changed = assignInBudget({ budget: changed, categoryId: category.id, amount: amountFor(category) });
  }
  return changed;
}
