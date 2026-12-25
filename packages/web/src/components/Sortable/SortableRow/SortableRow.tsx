import type { HTMLAttributes } from 'react';
import { useItem } from '../useSortableItem.ts';
import { HandleContext } from '../contexts.ts';

export function SortableRow(row: HTMLAttributes<HTMLTableRowElement> & { 'data-row-key'?: string }) {
  const { handle, ref, props } = useItem({ id: row['data-row-key'] ?? '', style: row.style });
  return (
    <HandleContext.Provider value={handle}>
      <tr {...row} ref={ref} {...props} />
    </HandleContext.Provider>
  );
}
