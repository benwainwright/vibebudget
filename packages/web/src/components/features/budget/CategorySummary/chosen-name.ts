import { type BudgetCategoryLine, requirePresent } from '@budget/core';

export const getChosenName = (categories: readonly BudgetCategoryLine[]): string =>
  categories.length === 1 ? requirePresent(categories[0]).name : `${String(categories.length)} categories`;
