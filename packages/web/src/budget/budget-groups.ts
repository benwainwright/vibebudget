import type { BudgetGroupLine, BudgetCategoryLine, Minor } from '@budget/core';

export function searchGroups<Group extends BudgetGroupLine>(groups: Group[], search: string): Group[] {
  const wanted = search.trim().toLowerCase();
  const isMatch = (name: string) => name.toLowerCase().includes(wanted);
  return groups
    .map((group) => (isMatch(group.name) ? group : { ...group, categories: group.categories.filter(({ name }) => isMatch(name)) }))
    .filter((group) => isMatch(group.name) || group.categories.length > 0);
}

export function listFundedGroups<Group extends BudgetGroupLine>(groups: Group[]): Group[] {
  return groups
    .map((group) => ({ ...group, categories: group.categories.filter(({ available }) => available > 0) }))
    .filter((group) => group.categories.length > 0);
}

export const findTargetAsks = (category: BudgetCategoryLine): Minor | null => category.targetLikely ?? category.target;

export const computeTargetToGo = (category: BudgetCategoryLine): Minor =>
  category.targetSnoozed ? 0 : Math.max((findTargetAsks(category) ?? 0) - category.targetFunded, 0);
