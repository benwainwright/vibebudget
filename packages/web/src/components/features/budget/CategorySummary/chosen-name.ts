import { type BudgetCategoryLine, required } from '@budget/core';

export const chosenName = (categories: readonly BudgetCategoryLine[]): string =>
  categories.length === 1
    ? required(categories[0]).name
    : `${String(categories.length)} categories`;
