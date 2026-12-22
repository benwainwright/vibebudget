import type { BudgetGroupLine } from '@budget/core';
import { useState } from 'react';

const COLLAPSED_KEY = 'budget.collapsed-groups';

/** The category groups collapsed on the budget, as last left on this device. Groups start expanded. */
export function useCollapsedGroups(): [ReadonlySet<string>, (groupId: string) => void] {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set((localStorage.getItem(COLLAPSED_KEY) ?? '').split(',').filter(Boolean)),
  );
  const toggle = (groupId: string) => {
    const next = new Set(collapsed);
    if (!next.delete(groupId)) next.add(groupId);
    localStorage.setItem(COLLAPSED_KEY, [...next].join(','));
    setCollapsed(next);
  };
  return [collapsed, toggle];
}

/**
 * The groups with a category whose name contains the search, and only those
 * categories. A group whose own name matches keeps all of its categories.
 * Totals stay those of the whole group.
 */
export function searchGroups(groups: BudgetGroupLine[], search: string): BudgetGroupLine[] {
  const wanted = search.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(wanted);
  return groups.flatMap((group) => {
    if (matches(group.name)) return [group];
    const categories = group.categories.filter((category) => matches(category.name));
    return categories.length > 0 ? [{ ...group, categories }] : [];
  });
}
