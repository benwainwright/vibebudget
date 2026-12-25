import { type BudgetGroupLine, required } from '@budget/core';
import { sorted } from '../../../budget/arrange-budget.ts';
import { moveAmongShown } from '../../../budget/move-among-shown.ts';
import { useCollapsedGroups } from '../../../budget/useCollapsedGroups.ts';
import { isUnsaved } from '../../../cache/temporary-id.ts';
import { fillShown, type Lane } from '../../../components/Sortable/lanes.ts';
import type { BudgetView } from '../useBudgetView.ts';

export function useBudgetTable({ found, lines, list, edits, isSearching }: BudgetView) {
  const [collapsed, toggleGroup] = useCollapsedGroups();
  const byId = new Map(lines.map((category) => [category.id, category]));
  const lanes: Lane[] = found.map((group) => ({ id: group.id, items: group.categories.map((category) => category.id) }));
  const nameOf = (id: string) => required(byId.get(id)).name;
  const inLane = (group: BudgetGroupLine, shown: readonly Lane[]): BudgetGroupLine => {
    const { items } = required(shown.find((lane) => lane.id === group.id));
    return { ...group, categories: items.map((id) => byId.get(id)).filter((line) => line !== undefined) };
  };
  const reorderGroups = (order: string[]) => {
    const all = sorted(required(list).groups).map((group) => group.id);
    edits.reorderGroups.mutate(fillShown(all, order).filter((id) => !isUnsaved(id)));
  };
  const moveCategory = (id: string, shown: Lane[]) => {
    edits.moveCategory.mutate(moveAmongShown({ categoriesData: required(list), id, shown }));
  };
  const isExpanded = (id: string) => isSearching || !collapsed.has(id);
  return { lanes, nameOf, inLane, reorderGroups, moveCategory, isExpanded, toggleGroup };
}
