import type { BudgetCategoryLine, BudgetGroupLine, Minor } from '@budget/core';
import { useState } from 'react';

const COLLAPSED_KEY = 'budget.collapsed-groups';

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

export function useTicked(): { ticked: ReadonlySet<string>; tick: (ids: readonly string[], isOn: boolean) => void; clear: () => void } {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const tick = (ids: readonly string[], isOn: boolean) => {
    setTicked((before) => {
      const next = new Set(before);
      for (const id of ids) {
        if (isOn) next.add(id);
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
