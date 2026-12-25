import type { ReactNode } from 'react';
import { useItem } from '../useSortableItem.ts';
import { HandleContext } from '../contexts.ts';

export function SortableBody({ id, children }: { id: string; children: ReactNode }) {
  const { handle, ref, props } = useItem({ id });
  return (
    <HandleContext.Provider value={handle}>
      <tbody ref={ref} {...props}>
        {children}
      </tbody>
    </HandleContext.Provider>
  );
}
