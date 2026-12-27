import type { BudgetGroupLine, BudgetCategoryLine, Minor } from '@budget/core';

export function searchGroups(groups: BudgetGroupLine[], search: string): BudgetGroupLine[] {
  const wanted = search.trim().toLowerCase();
  const isMatch = (name: string) => name.toLowerCase().includes(wanted);
  return groups
    .map((group) =>
      isMatch(group.name)
        ? group
        : { ...group, categories: group.categories.filter(({ name }) => isMatch(name)) },
    )
    .filter((group) => isMatch(group.name) || group.categories.length > 0);
}

export const targetAsks = (category: BudgetCategoryLine): Minor | null =>
  category.targetLikely ?? category.target;

export const targetToGo = (category: BudgetCategoryLine): Minor =>
  category.targetSnoozed ? 0 : Math.max((targetAsks(category) ?? 0) - category.targetFunded, 0);
