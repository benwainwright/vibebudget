import type { BudgetGroupLine } from '@budget/core';
import { useState } from 'react';
import { searchGroups } from '../../budget/budget-groups.ts';
import { shownGroups } from '../../budget/shown-groups.ts';
import { useCategoryEdits } from '../../budget/useCategoryEdits.ts';
import { useTicked } from '../../budget/useTicked.ts';
import type { Editing } from '../../components/CategoryEditor/types.ts';
import { useCategories } from '../../queries/use-queries.ts';

export function useBudgetView(groups: BudgetGroupLine[]) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const { ticked, tick, clear } = useTicked();
  const edits = useCategoryEdits();
  const list = useCategories().data;
  const visible = shownGroups(groups);
  const isSearching = search.trim() !== '';
  const found = searchGroups(visible, search);
  const lines = visible.flatMap((group) => group.categories);
  return {
    search,
    setSearch,
    editing,
    setEditing,
    ticked,
    tick,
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
