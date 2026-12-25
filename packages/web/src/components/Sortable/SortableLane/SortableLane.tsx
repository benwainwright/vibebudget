import { type ReactNode, useContext } from 'react';
import { LanesContext, ListContext } from '../contexts.ts';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';

export function SortableLane({ id, children }: { id: string; children: ReactNode }) {
  const { lanes, step } = useContext(LanesContext)!;
  return (
    <SortableContext items={lanes.find((lane) => lane.id === id)!.items} strategy={verticalListSortingStrategy}>
      <ListContext.Provider value={{ step }}>{children}</ListContext.Provider>
    </SortableContext>
  );
}
