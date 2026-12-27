import { useItem } from '#src/components/core/Sortable/useSortableItem.ts';
import { type SortableRowProperties } from './SortableRow.tsx';

export function useSortableRow(row: SortableRowProperties) {
  const {
    handle,
    ref: setNode,
    props,
  } = useItem({ id: row['data-row-key'] ?? '', style: row.style });
  return {
    handle,
    ref: (element: HTMLElement | null) => {
      setNode(element);
      row.watch?.(element);
    },
    props,
  };
}
