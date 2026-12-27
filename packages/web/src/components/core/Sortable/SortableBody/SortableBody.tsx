import type { ReactNode } from 'react';

import { HandleContext } from '#src/components/core/Sortable/contexts.ts';
import { useSortableBody } from './useSortableBody.ts';

export interface SortableBodyProperties {
  readonly id: string;
  readonly children: ReactNode;
}

export function SortableBody({ id, children }: SortableBodyProperties) {
  const { handle, ref, props } = useSortableBody({ id });
  return (
    <HandleContext.Provider value={handle}>
      <tbody ref={ref} {...props}>
        {children}
      </tbody>
    </HandleContext.Provider>
  );
}
