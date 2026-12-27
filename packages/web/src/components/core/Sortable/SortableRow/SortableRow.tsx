import type { HTMLAttributes } from 'react';

import { HandleContext } from '#src/components/core/Sortable/contexts.ts';
import { useSortableRow } from './useSortableRow.ts';

export interface SortableRowProperties extends HTMLAttributes<HTMLTableRowElement> {
  readonly 'data-row-key'?: string;
  readonly watch?: ((element: Element | null) => void) | undefined;
}

export function SortableRow({ watch, ...row }: Readonly<SortableRowProperties>) {
  const { handle, ref, props } = useSortableRow({ watch, ...row });
  return (
    <HandleContext.Provider value={handle}>
      <tr {...row} ref={ref} {...props} />
    </HandleContext.Provider>
  );
}
