import { type BudgetCategoryLine, type BudgetMonth, type Minor, withGivenUp } from '@budget/core';

interface ChangeGivenUpInput {
  budget: BudgetMonth;
  categoryId: string;
  givenUpIn: (line: BudgetCategoryLine) => Minor;
}

export function changeGivenUp({ budget, categoryId, givenUpIn }: ChangeGivenUpInput): BudgetMonth {
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((line) =>
        line.id === categoryId ? withGivenUp(line, givenUpIn(line)) : line,
      ),
    })),
  };
}

export const withNothingGivenUp = (budget: BudgetMonth): BudgetMonth => ({
  ...budget,
  groups: budget.groups.map((group) => ({
    ...group,
    categories: group.categories.map((line) => withGivenUp(line, 0)),
  })),
});
