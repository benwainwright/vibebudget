import { type ReactNode } from 'react';
import { ListContext } from '#src/components/core/Sortable/contexts.ts';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useSortableLane } from './useSortableLane.ts';

interface SortableLaneProperties {
  readonly id: string;
  readonly children: ReactNode;
}

export function SortableLane({ id, children }: SortableLaneProperties) {
  const { items, step } = useSortableLane(id);
  return (
    <SortableContext items={items} strategy={verticalListSortingStrategy}>
      <ListContext.Provider value={{ step }}>{children}</ListContext.Provider>
    </SortableContext>
  );
}
