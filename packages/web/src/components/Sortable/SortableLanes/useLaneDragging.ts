import type { DragEndEvent, DragOverEvent, DragStartEvent, UniqueIdentifier } from '@dnd-kit/core';
import { required } from '@budget/core';
import { useState } from 'react';
import { draggedOver, droppedOn, type Lane } from '../lanes.ts';
import { reordered } from '../reorder.ts';
import type { SortableLanesProperties } from './SortableLanes.tsx';

export type LanesInput = Pick<SortableLanesProperties, 'lanes' | 'onMoveItem' | 'onReorderLanes'>;

const isMoved = (before: readonly Lane[], after: readonly Lane[]) =>
  after.some((lane, index) => lane.items.join(',') !== required(before.at(index)).items.join(','));

interface LaneDrop extends Pick<LanesInput, 'onReorderLanes'> {
  laneIds: string[];
  event: DragEndEvent;
}

function dropLane({ laneIds, event, onReorderLanes }: LaneDrop) {
  const next = reordered(laneIds, event);
  if (next.some((id, index) => id !== laneIds.at(index))) onReorderLanes(next);
}

interface ItemDrop extends Pick<LanesInput, 'lanes' | 'onMoveItem'> {
  shown: readonly Lane[];
  event: DragEndEvent;
}

function dropItem({ lanes, shown, event, onMoveItem }: ItemDrop) {
  const { active, over } = event;
  if (!over) return;
  const next = droppedOn({ lanes: shown, item: active.id, over: over.id });
  if (isMoved(lanes, next)) onMoveItem(String(active.id), next);
}

export function useLaneDragging({ lanes, onMoveItem, onReorderLanes }: LanesInput) {
  const [drag, setDrag] = useState<{ item: string; lanes: Lane[] } | null>(null);
  const shown = drag?.lanes ?? lanes;
  const laneIds = lanes.map((lane) => lane.id);
  const isLane = (id: UniqueIdentifier) => laneIds.includes(String(id));
  const onDragStart = ({ active }: DragStartEvent) => {
    if (!isLane(active.id)) setDrag({ item: String(active.id), lanes: lanes.map((lane) => ({ ...lane, items: [...lane.items] })) });
  };
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (isLane(active.id)) return;
    setDrag((current) => ({
      item: String(active.id),
      lanes: draggedOver({ lanes: current?.lanes ?? lanes, item: active.id, over: over?.id ?? null }),
    }));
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
