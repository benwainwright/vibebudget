import type { BudgetGroupLine } from '@budget/core';
import { listShownGroups } from '#src/budget/shown-groups.ts';
import { useCategoryEdits } from '#src/budget/useCategoryEdits.ts';
import { useTicked } from '#src/budget/useTicked.ts';
import { useRangePick } from '#src/lib/useRangePick.ts';
import { useCategories } from '#src/queries/use-queries.ts';
import { useEditing } from './useEditing.ts';
import { useFoundCategories } from './useFoundCategories.ts';

export function useBudgetView(groups: BudgetGroupLine[]) {
  const { ticked, tick, clear } = useTicked();
  const edits = useCategoryEdits();
  const list = useCategories().data;
  const visible = listShownGroups(groups);
  const shown = useFoundCategories(visible);
  const editor = useEditing({
    onAdd: () => {
      shown.setIsFundedOnly(false);
      shown.setSearch('');
    },
  });
  const lines = visible.flatMap((group) => group.categories);
  const pick = useRangePick({ ids: shown.found.flatMap((group) => group.categories.map(({ id }) => id)), pick: tick });
  return {
    ...shown,
    ...editor,
    ticked,
    tick,
    pick,
    clear,
    edits,
    list,
    lines,
    hasGroups: groups.length > 0,
    hasVisible: visible.length > 0,
    chosen: lines.filter((category) => ticked.has(category.id)),
  };
}

export type BudgetView = ReturnType<typeof useBudgetView>;
