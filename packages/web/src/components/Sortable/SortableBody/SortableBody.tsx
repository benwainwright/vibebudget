import type { ReactNode } from 'react';

import { HandleContext } from '#src/components/Sortable/contexts.ts';
import { useSortableBody } from './useSortableBody.ts';

export interface SortableBodyProperties {
  readonly id: string;
  readonly watch?: ((element: Element | null) => void) | undefined;
  readonly children: ReactNode;
}

export function SortableBody({ id, watch, children }: SortableBodyProperties) {
  const { handle, ref, props } = useSortableBody({ id, watch });
  return (
    <HandleContext.Provider value={handle}>
      <tbody ref={ref} {...props}>
        {children}
      </tbody>
    </HandleContext.Provider>
  );
}
