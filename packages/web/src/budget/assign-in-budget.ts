import {
  type BudgetCategoryLine,
  billsShort,
  type BudgetMonth,
  currentMonth,
  givenUpAfterAdding,
  givenUpAfterTaking,
  type Minor,
} from '@budget/core';
import { changeGivenUp } from './given-up-in-budget.ts';

interface Assignment {
  readonly budget: BudgetMonth;
  readonly categoryId: string;
  readonly amount: Minor;
}

function assignedLine(
  category: BudgetCategoryLine,
  { budget, amount }: Assignment,
): BudgetCategoryLine {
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
        : billsShort({
            scheduled: category.scheduled,
            available: available - (category.owedBefore ?? 0),
            until: budget.billsUntil,
          }),
  };
}

export function assignInBudget(assignment: Assignment): BudgetMonth {
  const { budget, categoryId, amount } = assignment;
  const isAssigned = (category: BudgetCategoryLine) => category.id === categoryId;
  const old = budget.groups
    .flatMap((group) => group.categories)
    .find((category) => isAssigned(category));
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
          categories: group.categories.map((category) =>
            isAssigned(category) ? assignedLine(category, assignment) : category,
          ),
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

const lineIn = (budget: BudgetMonth, categoryId: string) =>
  budget.groups.flatMap((group) => group.categories).find((category) => category.id === categoryId);

export function assignByHandInBudget(assignment: Assignment): BudgetMonth {
  const { budget, categoryId, amount } = assignment;
  const added = amount - (lineIn(budget, categoryId)?.assigned ?? 0);
  return changeGivenUp({
    budget: assignInBudget(assignment),
    categoryId,
    givenUpIn: (line) => givenUpAfterAdding(line, added),
  });
}

interface MoneyMove {
  readonly fromCategoryId: string;
  readonly toCategoryId: string;
  readonly amount: Minor;
}

export function moveInBudget(
  budget: BudgetMonth,
  { fromCategoryId, toCategoryId, amount }: MoneyMove,
): BudgetMonth {
  const from = lineIn(budget, fromCategoryId);
  const taken = assignInBudget({
    budget,
    categoryId: fromCategoryId,
    amount: (from?.assigned ?? 0) - amount,
  });
  const givenUp = from ? givenUpAfterTaking(from, amount) : 0;
  return assignByHandInBudget({
    budget: changeGivenUp({ budget: taken, categoryId: fromCategoryId, givenUpIn: () => givenUp }),
    categoryId: toCategoryId,
    amount: (lineIn(budget, toCategoryId)?.assigned ?? 0) + amount,
  });
}

export function assignEach(
  budget: BudgetMonth,
  amountFor: (category: BudgetCategoryLine) => Minor,
): BudgetMonth {
  let changed = budget;
  const categories = budget.groups.flatMap((group) => group.categories);
  for (const category of categories) {
    changed = assignInBudget({
      budget: changed,
      categoryId: category.id,
      amount: amountFor(category),
    });
  }
  return changed;
}
