import { type UniqueIdentifier, type CollisionDetection, closestCenter, pointerWithin } from '@dnd-kit/core';
import { requirePresent } from '@budget/core';
import { findMovedBy } from './reorder.ts';
import { arrayMove } from '@dnd-kit/sortable';

export interface Lane {
  id: string;
  name?: string;
  items: string[];
}

export function fillShown(all: readonly string[], shown: readonly string[]): string[] {
  const wanted = new Set(shown);
  const next = shown.values();
  return all.map((id) => (wanted.has(id) ? requirePresent(next.next().value) : id));
}

export function findLaneOf(lanes: readonly Lane[], item: UniqueIdentifier): Lane | undefined {
  return lanes.find((lane) => lane.items.includes(String(item)));
}

export function listMovedAcross({ lanes, item, to, index }: { lanes: readonly Lane[]; item: string; to: string; index: number }): Lane[] {
  return lanes.map((lane) => {
    const items = lane.items.filter((id) => id !== item);
    if (lane.id === to) {
      items.splice(index, 0, item);
    }
    return { ...lane, items };
  });
}

export function findSteppedBy({ lanes, item, by }: { lanes: readonly Lane[]; item: string; by: -1 | 1 }): Lane[] | null {
  const from = requirePresent(findLaneOf(lanes, item));
  const within = findMovedBy({ ids: from.items, id: item, by });
  if (within) {
    return lanes.map((lane) => (lane === from ? { ...lane, items: within } : lane));
  }
  const next = lanes[lanes.indexOf(from) + by];
  if (!next) {
    return null;
  }
  return listMovedAcross({ lanes, item, to: next.id, index: by === -1 ? next.items.length : 0 });
}

interface DraggedOverInput {
  lanes: readonly Lane[];
  item: UniqueIdentifier;
  over: UniqueIdentifier | null;
}

export function listDraggedOver({ lanes, item, over }: DraggedOverInput): Lane[] {
  const from = findLaneOf(lanes, item);
  const to = lanes.find((lane) => lane.id === over) ?? (over === null ? undefined : findLaneOf(lanes, over));
  if (!from || !to || from === to) {
    return [...lanes];
  }
  const index = to.id === over ? to.items.length : to.items.indexOf(String(over));
  return listMovedAcross({ lanes, item: String(item), to: to.id, index });
}

export function listDroppedOn({ lanes, item, over }: { lanes: readonly Lane[]; item: UniqueIdentifier; over: UniqueIdentifier }): Lane[] {
  return lanes.map((lane) =>
    lane.items.includes(String(item)) && lane.items.includes(String(over))
      ? { ...lane, items: arrayMove(lane.items, lane.items.indexOf(String(item)), lane.items.indexOf(String(over))) }
      : lane,
  );
}

export function createLaneCollisions(lanes: readonly Lane[]): CollisionDetection {
  const isLane = (id: UniqueIdentifier) => lanes.some((lane) => lane.id === id);
  return (arguments_) => {
    const laneTargets = arguments_.droppableContainers.filter((container) => isLane(container.id));
    if (isLane(arguments_.active.id)) {
      return closestCenter({ ...arguments_, droppableContainers: laneTargets });
    }
    const itemTargets = arguments_.droppableContainers.filter((container) => !isLane(container.id));
    const [under] = pointerWithin({ ...arguments_, droppableContainers: laneTargets });
    if (!under) {
      return closestCenter({ ...arguments_, droppableContainers: itemTargets });
    }
    const items = requirePresent(lanes.find((lane) => lane.id === under.id)).items;
    const inLane = itemTargets.filter((container) => items.includes(String(container.id)));
    return inLane.length > 0 ? closestCenter({ ...arguments_, droppableContainers: inLane }) : [under];
  };
}
