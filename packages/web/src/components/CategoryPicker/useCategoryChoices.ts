import { type Minor, currentMonth, INCOME_CATEGORY_ID } from '@budget/core';
import { useCategories, useBudget } from '../../queries/use-queries.ts';
import { useMemo } from 'react';

export interface Choice {
  id: string;
  name: string;
  group: string;
  available: Minor | null;
}

export function useCategoryChoices(canPickIncome: boolean): Choice[] {
  const categories = useCategories();
  const budget = useBudget(currentMonth());
  return useMemo(() => {
    const left = new Map(budget.data?.groups.flatMap((group) => group.categories).map((line) => [line.id, line.available]));
    const groups = (categories.data?.groups ?? []).toSorted((first, second) => first.sortOrder - second.sortOrder);
    const all = categories.data?.categories ?? [];
    const choices: Choice[] = canPickIncome ? [{ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Income', available: null }] : [];
    for (const group of groups) {
      const inGroup = all
        .filter((category) => category.groupId === group.id)
        .toSorted((first, second) => first.sortOrder - second.sortOrder);
      choices.push(
        ...inGroup.map((category) => ({ id: category.id, name: category.name, group: group.name, available: left.get(category.id) ?? 0 })),
      );
    }
    return choices;
  }, [categories.data, budget.data, canPickIncome]);
}
