import type { HTMLAttributes } from 'react';

import { HandleContext } from '#src/components/Sortable/contexts.ts';
import { useSortableRow } from './useSortableRow.ts';

export interface SortableRowProperties extends HTMLAttributes<HTMLTableRowElement> {
  readonly 'data-row-key'?: string;
}

export function SortableRow(row: Readonly<SortableRowProperties>) {
  const { handle, ref, props } = useSortableRow(row);
  return (
    <HandleContext.Provider value={handle}>
      <tr {...row} ref={ref} {...props} />
    </HandleContext.Provider>
  );
}
