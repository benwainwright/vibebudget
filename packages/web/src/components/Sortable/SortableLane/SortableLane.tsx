import { type ReactNode } from 'react';
import { ListContext } from '../contexts.ts';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useSortableLane } from './useSortableLane.ts';

interface SortableLaneProperties {
  readonly id: string;
  readonly children: ReactNode;
}

export function SortableLane({ id, children }: SortableLaneProperties) {
  const { lanes, step } = useSortableLane();
  return (
    <SortableContext items={lanes.find((lane) => lane.id === id)!.items} strategy={verticalListSortingStrategy}>
      <ListContext.Provider value={{ step }}>{children}</ListContext.Provider>
    </SortableContext>
  );
}
