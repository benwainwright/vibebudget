import type { BudgetGroupLine } from '@budget/core';
import { useDeferredValue, useState } from 'react';
import { searchGroups } from '#src/budget/budget-groups.ts';
import { shownGroups } from '#src/budget/shown-groups.ts';
import { useCategoryEdits } from '#src/budget/useCategoryEdits.ts';
import { useTicked } from '#src/budget/useTicked.ts';
import { useRangePick } from '#src/lib/useRangePick.ts';
import { useCategories } from '#src/queries/use-queries.ts';
import { useEditing } from './useEditing.ts';

export function useBudgetView(groups: BudgetGroupLine[]) {
  const [search, setSearch] = useState('');
  const sought = useDeferredValue(search);
  const { ticked, tick, clear } = useTicked();
  const edits = useCategoryEdits();
  const list = useCategories().data;
  const visible = shownGroups(groups);
  const isSearching = sought.trim() !== '';
  const found = searchGroups(visible, sought);
  const lines = visible.flatMap((group) => group.categories);
  const pick = useRangePick({
    ids: found.flatMap((group) => group.categories.map(({ id }) => id)),
    pick: tick,
  });
  return {
    search,
    setSearch,
    ...useEditing(),
    ticked,
    tick,
    pick,
    clear,
    edits,
    list,
    isSearching,
    found,
    lines,
    hasGroups: groups.length > 0,
    hasVisible: visible.length > 0,
    chosen: lines.filter((category) => ticked.has(category.id)),
  };
}

export type BudgetView = ReturnType<typeof useBudgetView>;
