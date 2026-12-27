import { useLineEdits } from '#src/budget/useLineEdits.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import type { GroupRowsProperties } from './GroupRows.tsx';
import type { RowTools } from './row-tools.ts';

export function useGroupRows({
  month,
  group,
  view,
}: Pick<GroupRowsProperties, 'month' | 'group' | 'view'>) {
  const { list, isSearching, ticked, tick, pick, setEditing } = view;
  const tools: RowTools = {
    month,
    isFixed: isSearching,
    lineEdits: useLineEdits(month),
    ticked,
    onTick: tick,
    onPick: pick,
    onEdit: setEditing,
    savedCategory: (id) =>
      list?.categories.find((candidate) => candidate.id === id && !isUnsaved(id)),
  };
  return {
    tools,
    savedGroup: list?.groups.find(
      (candidate) => candidate.id === group.id && !isUnsaved(candidate.id),
    ),
  };
}
