import { type Lane, laneCollisions, draggedOver, droppedOn } from '../lanes.ts';
import { type ReactNode } from 'react';

import { DndContext, MeasuringStrategy, DragOverlay } from '@dnd-kit/core';
import { reordered } from '../reorder.ts';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ListContext, LanesContext } from '../contexts.ts';
import { stepper } from '../stepper.ts';
import { useSortableLanes } from './useSortableLanes.ts';

export interface SortableLanesProperties {
  readonly lanes: readonly Lane[];
  readonly overlay: (item: string) => ReactNode;
  readonly onReorderLanes: (ids: string[]) => void;
  readonly onMoveItem: (item: string, lanes: Lane[]) => void;
  readonly children: (lanes: readonly Lane[]) => ReactNode;
}

export function SortableLanes({ lanes, onReorderLanes, onMoveItem, overlay, children }: SortableLanesProperties) {
  const { sensors, drag, setDrag, shown, laneIds, isLane, isChanged, step } = useSortableLanes({ lanes, onMoveItem });
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={laneCollisions(shown)}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={({ active }) => {
        if (!isLane(active.id)) setDrag({ item: String(active.id), lanes: lanes.map((lane) => ({ ...lane, items: [...lane.items] })) });
      }}
      onDragOver={({ active, over }) => {
        if (!isLane(active.id))
          setDrag((current) => ({
            item: String(active.id),
            lanes: draggedOver({ lanes: current?.lanes ?? lanes, item: active.id, over: over?.id ?? null }),
          }));
      }}
      onDragEnd={(event) => {
        if (isLane(event.active.id)) {
          const next = reordered(laneIds, event);
          if (next.some((id, index) => id !== laneIds.at(index))) onReorderLanes(next);
          return;
        }
        setDrag(null);
        if (!event.over) return;
        const next = droppedOn({ lanes: shown, item: event.active.id, over: event.over.id });
        if (isChanged(next)) onMoveItem(String(event.active.id), next);
      }}
      onDragCancel={() => {
        setDrag(null);
      }}
    >
      <SortableContext items={laneIds} strategy={verticalListSortingStrategy}>
        <ListContext.Provider value={{ step: stepper(laneIds, onReorderLanes) }}>
          <LanesContext.Provider value={{ lanes: shown, step }}>{children(shown)}</LanesContext.Provider>
        </ListContext.Provider>
      </SortableContext>
      <DragOverlay>{drag ? overlay(drag.item) : null}</DragOverlay>
    </DndContext>
  );
}
