import type { ReactNode } from 'react';
import { useDragSensors } from '../useDragSensors.ts';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { reordered } from '../reorder.ts';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ListContext } from '../contexts.ts';
import { stepper } from '../stepper.ts';

export function SortableList<T extends string>({
  ids,
  onReorder,
  children,
}: {
  ids: readonly T[];
  onReorder: (ids: T[]) => void;
  children: ReactNode;
}) {
  const sensors = useDragSensors();
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={(event) => {
        const next = reordered(ids, event);
        if (next.some((id, index) => id !== ids.at(index))) onReorder(next);
      }}
    >
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <ListContext.Provider value={{ step: stepper(ids, onReorder as (ids: string[]) => void) }}>{children}</ListContext.Provider>
      </SortableContext>
    </DndContext>
  );
}
