import { type Lane, steppedBy, laneCollisions, draggedOver, droppedOn } from '../lanes.ts';
import { type ReactNode, useState } from 'react';
import { useDragSensors } from '../useDragSensors.ts';
import { type UniqueIdentifier, DndContext, MeasuringStrategy, DragOverlay } from '@dnd-kit/core';
import { reordered } from '../reorder.ts';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ListContext, LanesContext } from '../contexts.ts';
import { stepper } from '../stepper.ts';

export function SortableLanes({
  lanes,
  onReorderLanes,
  onMoveItem,
  overlay,
  children,
}: {
  lanes: readonly Lane[];
  overlay: (item: string) => ReactNode;
  onReorderLanes: (ids: string[]) => void;
  onMoveItem: (item: string, lanes: Lane[]) => void;
  children: (lanes: readonly Lane[]) => ReactNode;
}) {
  const sensors = useDragSensors();
  const [drag, setDrag] = useState<{ item: string; lanes: Lane[] } | null>(null);
  const shown = drag?.lanes ?? lanes;
  const laneIds = lanes.map((lane) => lane.id);
  const isLane = (id: UniqueIdentifier) => laneIds.includes(String(id));
  const isChanged = (next: readonly Lane[]) => next.some((lane, index) => lane.items.join(',') !== lanes.at(index)!.items.join(','));
  const step = (item: string, by: -1 | 1) => {
    const next = steppedBy({ lanes, item, by });
    if (next) onMoveItem(item, next);
  };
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
