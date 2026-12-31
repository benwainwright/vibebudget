import { type BudgetCategoryLine, type Minor, sum } from '@budget/core';

export const computeActivityWithCash = ({ activity, cashActivity = 0 }: Pick<BudgetCategoryLine, 'activity' | 'cashActivity'>): Minor =>
  activity + cashActivity;

export const computeTotalCashActivity = (categories: readonly Pick<BudgetCategoryLine, 'cashActivity'>[]): Minor =>
  sum(categories.map(({ cashActivity = 0 }) => cashActivity));
