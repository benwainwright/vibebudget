import type { BudgetCategoryLine, BudgetGroupLine, Minor } from '@budget/core';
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

/** What a category's target asks of the month. For a month still to come, that takes the months before it to have met theirs. */
export const targetAsks = (category: BudgetCategoryLine): Minor | null => category.targetLikely ?? category.target;

/** How much more a category's target asks for this month: nothing once it's met, or while it's snoozed. */
export const targetToGo = (category: BudgetCategoryLine): Minor =>
  category.targetSnoozed ? 0 : Math.max((targetAsks(category) ?? 0) - category.targetFunded, 0);

/** The categories ticked on the budget, by id. They stay ticked from month to month. */
export function useTicked(): { ticked: ReadonlySet<string>; tick: (ids: readonly string[], on: boolean) => void; clear: () => void } {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const tick = (ids: readonly string[], on: boolean) => {
    setTicked((before) => {
      const next = new Set(before);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };
  return {
    ticked,
    tick,
    clear: () => {
      setTicked(new Set());
    },
  };
}
