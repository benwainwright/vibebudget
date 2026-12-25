import type { BudgetGroupLine, BudgetCategoryLine, Minor } from '@budget/core';

export function searchGroups(groups: BudgetGroupLine[], search: string): BudgetGroupLine[] {
  const wanted = search.trim().toLowerCase();
  const isMatch = (name: string) => name.toLowerCase().includes(wanted);
  return groups.flatMap((group) => {
    if (isMatch(group.name)) return [group];
    const categories = group.categories.filter((category) => isMatch(category.name));
    return categories.length > 0 ? [{ ...group, categories }] : [];
  });
}

export const targetAsks = (category: BudgetCategoryLine): Minor | null => category.targetLikely ?? category.target;

export const targetToGo = (category: BudgetCategoryLine): Minor =>
  category.targetSnoozed ? 0 : Math.max((targetAsks(category) ?? 0) - category.targetFunded, 0);
