import {
  required,
  type CategoryGroup,
  type Category,
  type BudgetMonth,
  type BudgetGroupLine,
  type BudgetCategoryLine,
  valueFor,
} from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { totalCashActivity } from './activity-with-cash.ts';

export interface CategoriesData {
  groups: CategoryGroup[];
  categories: Category[];
}

export const sorted = <Value extends { sortOrder: number }>(items: readonly Value[]): Value[] =>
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
    groups: sorted(groups).map(({ id, name }): BudgetGroupLine => {
      const own = sorted(categories.filter((category) => category.groupId === id)).map((category): BudgetCategoryLine => ({
        ...(lines.get(category.id) ?? { ...emptyLine, ...noTarget }),
        id: category.id,
        name: category.name,
        hidden: category.hidden,
      }));
      const total = (of: keyof typeof emptyLine) => own.reduce((sum, line) => sum + valueFor(line, of), 0);
      return {
        ...groupLines.get(id),
        id,
        name,
        assigned: total('assigned'),
        activity: total('activity'),
        cashActivity: totalCashActivity(own),
        available: total('available'),
        categories: own,
      };
    }),
  };
}

export function changeCategories(queryClient: QueryClient, change: (data: CategoriesData) => CategoriesData) {
  const data = change(required(queryClient.getQueryData<CategoriesData>(['categories'])));
  queryClient.setQueryData<CategoriesData>(['categories'], data);
  queryClient.setQueriesData<BudgetMonth>({ queryKey: ['budget'] }, (budget) => budget && arrangeBudget(budget, data));
}
