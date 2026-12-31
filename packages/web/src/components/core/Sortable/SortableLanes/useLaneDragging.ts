import type { DragEndEvent, DragOverEvent, DragStartEvent, UniqueIdentifier } from '@dnd-kit/core';
import { requirePresent } from '@budget/core';
import { useState } from 'react';
import { listDraggedOver, listDroppedOn, type Lane } from '#src/components/core/Sortable/lanes.ts';
import { listReordered } from '#src/components/core/Sortable/reorder.ts';
import type { SortableLanesProperties } from './SortableLanes.tsx';

export type LanesInput = Pick<SortableLanesProperties, 'lanes' | 'onMoveItem' | 'onReorderLanes'>;

const isMoved = (before: readonly Lane[], after: readonly Lane[]) =>
  after.some((lane, index) => lane.items.join(',') !== requirePresent(before.at(index)).items.join(','));

interface LaneDrop extends Pick<LanesInput, 'onReorderLanes'> {
  laneIds: string[];
  event: DragEndEvent;
}

function dropLane({ laneIds, event, onReorderLanes }: LaneDrop) {
  const next = listReordered(laneIds, event);
  if (next.some((id, index) => id !== laneIds.at(index))) {
    onReorderLanes(next);
  }
}

interface ItemDrop extends Pick<LanesInput, 'lanes' | 'onMoveItem'> {
  shown: readonly Lane[];
  event: DragEndEvent;
}

function dropItem({ lanes, shown, event, onMoveItem }: ItemDrop) {
  const { active, over } = event;
  if (!over) {
    return;
  }
  const next = listDroppedOn({ lanes: shown, item: active.id, over: over.id });
  if (isMoved(lanes, next)) {
    onMoveItem(String(active.id), next);
  }
}

const listCopyLanes = (lanes: readonly Lane[]): Lane[] => lanes.map((lane) => ({ ...lane, items: [...lane.items] }));

const dragAfter = (lanes: readonly Lane[], { active, over }: DragOverEvent) => ({
  item: String(active.id),
  lanes: listDraggedOver({ lanes, item: active.id, over: over?.id ?? null }),
});

export function useLaneDragging({ lanes, onMoveItem, onReorderLanes }: LanesInput) {
  const [drag, setDrag] = useState<{ item: string; lanes: Lane[] } | null>(null);
  const shown = drag?.lanes ?? lanes;
  const laneIds = lanes.map((lane) => lane.id);
  const isLane = (id: UniqueIdentifier) => laneIds.includes(String(id));
  const onDragStart = ({ active }: DragStartEvent) => {
    if (!isLane(active.id)) {
      setDrag({ item: String(active.id), lanes: listCopyLanes(lanes) });
    }
  };
  const onDragOver = (event: DragOverEvent) => {
    if (!isLane(event.active.id)) {
      setDrag((current) => dragAfter(current?.lanes ?? lanes, event));
    }
  };
  const onDragEnd = (event: DragEndEvent) => {
    if (isLane(event.active.id)) {
      dropLane({ laneIds, event, onReorderLanes });
      return;
    }
    setDrag(null);
    dropItem({ lanes, shown, event, onMoveItem });
  };
  const onDragCancel = () => {
    setDrag(null);
  };
  return { drag, shown, laneIds, handlers: { onDragStart, onDragOver, onDragEnd, onDragCancel } };
}
