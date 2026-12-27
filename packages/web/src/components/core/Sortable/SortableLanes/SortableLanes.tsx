import { type Lane, laneCollisions } from '#src/components/core/Sortable/lanes.ts';
import { type ReactNode } from 'react';

import { DndContext, MeasuringStrategy, DragOverlay } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ListContext, LanesContext } from '#src/components/core/Sortable/contexts.ts';
import { DRAG_HELP } from '#src/components/core/Sortable/drag-help.ts';
import { stepper } from '#src/components/core/Sortable/stepper.ts';
import { useSortableLanes } from './useSortableLanes.ts';

export interface SortableLanesProperties {
  readonly lanes: readonly Lane[];
  readonly overlay: (item: string) => ReactNode;
  readonly onReorderLanes: (ids: string[]) => void;
  readonly onMoveItem: (item: string, lanes: Lane[]) => void;
  readonly children: (lanes: readonly Lane[]) => ReactNode;
}

export function SortableLanes({
  lanes,
  onReorderLanes,
  onMoveItem,
  overlay,
  children,
}: SortableLanesProperties) {
  const { drag, shown, laneIds, step, dragging } = useSortableLanes({
    lanes,
    onMoveItem,
    onReorderLanes,
  });
  return (
    <DndContext
      {...dragging}
      accessibility={DRAG_HELP}
      collisionDetection={laneCollisions(shown)}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
    >
      <SortableContext items={laneIds} strategy={verticalListSortingStrategy}>
        <ListContext.Provider value={{ step: stepper(laneIds, onReorderLanes) }}>
          <LanesContext.Provider value={{ lanes: shown, step }}>
            {children(shown)}
          </LanesContext.Provider>
        </ListContext.Provider>
      </SortableContext>
      <DragOverlay>{drag ? overlay(drag.item) : null}</DragOverlay>
    </DndContext>
  );
}
