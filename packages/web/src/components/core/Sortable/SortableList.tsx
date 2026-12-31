import type { ReactNode } from 'react';
import { useDragSensors } from './useDragSensors.ts';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { DRAG_HELP } from './drag-help.ts';
import { reordered } from './reorder.ts';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ListContext } from './contexts.ts';
import { stepper } from './stepper.ts';

interface SortableListProperties<Value extends string> {
  readonly ids: readonly Value[];
  readonly onReorder: (ids: Value[]) => void;
  readonly children: ReactNode;
}

export function SortableList<Value extends string>({ ids, onReorder, children }: SortableListProperties<Value>) {
  const sensors = useDragSensors();
  return (
    <DndContext
      accessibility={DRAG_HELP}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={(event) => {
        const next = reordered(ids, event);
        if (next.some((id, index) => id !== ids.at(index))) {
          onReorder(next);
        }
      }}
    >
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <ListContext.Provider value={{ step: stepper(ids, onReorder) }}>{children}</ListContext.Provider>
      </SortableContext>
    </DndContext>
  );
}
