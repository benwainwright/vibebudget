import {
  requirePresent,
  type CategoryGroup,
  type Category,
  type BudgetMonth,
  type BudgetGroupLine,
  type BudgetCategoryLine,
  getValue,
} from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { computeTotalCashActivity } from './activity-with-cash.ts';

export interface CategoriesData {
  groups: CategoryGroup[];
  categories: Category[];
}

export const sortItems = <Value extends { sortOrder: number }>(items: readonly Value[]): Value[] =>
  items.toSorted((first, second) => first.sortOrder - second.sortOrder);

const emptyLine = { assigned: 0, activity: 0, available: 0 };

const noTarget = {
  target: null,
  targetFunded: 0,
  targetRule: null,
  targetSetHere: false,
  targetSnoozed: false,
  scheduled: [],
  billsShort: 0,
};

export function arrangeBudget(budget: BudgetMonth, { groups, categories }: CategoriesData): BudgetMonth {
  const lines = new Map(budget.groups.flatMap((group) => group.categories).map((line) => [line.id, line]));
  const groupLines = new Map(budget.groups.map((group) => [group.id, group]));
  return {
    ...budget,
    groups: sortItems(groups).map(({ id, name }): BudgetGroupLine => {
      const own = sortItems(categories.filter((category) => category.groupId === id)).map((category): BudgetCategoryLine => ({
        ...(lines.get(category.id) ?? { ...emptyLine, ...noTarget }),
        id: category.id,
        name: category.name,
        hidden: category.hidden,
      }));
      const sumTotal = (of: keyof typeof emptyLine) => own.reduce((sum, line) => sum + getValue(line, of), 0);
      return {
        ...groupLines.get(id),
        id,
        name,
        assigned: sumTotal('assigned'),
        activity: sumTotal('activity'),
        cashActivity: computeTotalCashActivity(own),
        available: sumTotal('available'),
        categories: own,
      };
    }),
  };
}

export function changeCategories(queryClient: QueryClient, change: (data: CategoriesData) => CategoriesData) {
  const data = change(requirePresent(queryClient.getQueryData<CategoriesData>(['categories'])));
  queryClient.setQueryData<CategoriesData>(['categories'], data);
  queryClient.setQueriesData<BudgetMonth>({ queryKey: ['budget'] }, (budget) => budget && arrangeBudget(budget, data));
}
