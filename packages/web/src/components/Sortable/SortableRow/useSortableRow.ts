import { useItem } from '#src/components/Sortable/useSortableItem.ts';
import { type SortableRowProperties } from './SortableRow.tsx';

export function useSortableRow(row: SortableRowProperties) {
  const { handle, ref, props } = useItem({ id: row['data-row-key'] ?? '', style: row.style });
  return { handle, ref, props };
}
