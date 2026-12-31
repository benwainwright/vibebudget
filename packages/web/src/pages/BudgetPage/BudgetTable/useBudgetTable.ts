import { type BudgetGroupLine, requirePresent } from '@budget/core';
import { sortItems } from '#src/budget/arrange-budget.ts';
import { moveAmongShown } from '#src/budget/move-among-shown.ts';
import { useCollapsedGroups } from '#src/budget/useCollapsedGroups.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { useFirstRows } from '#src/components/core/FirstRows/useFirstRows.ts';
import { fillShown, type Lane } from '#src/components/core/Sortable/lanes.ts';
import { useUnchanged } from '#src/lib/useUnchanged.ts';
import type { BudgetView } from '#src/pages/BudgetPage/useBudgetView.ts';

const ROWS_ON_SCREEN = 12;

export function useBudgetTable({ found, lines, list, edits, isSearching }: BudgetView) {
  const [collapsed, toggleGroup] = useCollapsedGroups();
  const drawn = useFirstRows({
    items: found,
    count: ROWS_ON_SCREEN,
    rowsIn: (group) => (collapsed.has(group.id) ? 1 : group.categories.length + 1),
  });
  const byId = new Map(lines.map((category) => [category.id, category]));
  const lanes = useUnchanged<Lane[]>(
    drawn.map((group) => ({ id: group.id, name: group.name, items: group.categories.map((category) => category.id) })),
  );
  const { mutate: saveGroupOrder } = edits.reorderGroups;
  const { mutate: saveMove } = edits.moveCategory;
  const nameOf = (id: string) => requirePresent(byId.get(id)).name;
  const keepInLane = (group: BudgetGroupLine, shown: readonly Lane[]): BudgetGroupLine => {
    const { items } = requirePresent(shown.find((lane) => lane.id === group.id));
    return { ...group, categories: items.map((id) => byId.get(id)).filter((line) => line !== undefined) };
  };
  const reorderGroups = (order: string[]) => {
    const all = sortItems(requirePresent(list).groups).map((group) => group.id);
    saveGroupOrder(fillShown(all, order).filter((id) => !isUnsaved(id)));
  };
  const moveCategory = (id: string, shown: Lane[]) => {
    saveMove(moveAmongShown({ categoriesData: requirePresent(list), id, shown }));
  };
  const isExpanded = (id: string) => isSearching || !collapsed.has(id);
  return { drawn, lanes, nameOf, inLane: keepInLane, reorderGroups, moveCategory, isExpanded, toggleGroup };
}
