import {
  type UniqueIdentifier,
  type CollisionDetection,
  closestCenter,
  pointerWithin,
} from '@dnd-kit/core';
import { required } from '@budget/core';
import { movedBy } from './reorder.ts';
import { arrayMove } from '@dnd-kit/sortable';

export interface Lane {
  id: string;
  name?: string;
  items: string[];
}

export function fillShown(all: readonly string[], shown: readonly string[]): string[] {
  const wanted = new Set(shown);
  const next = shown.values();
  return all.map((id) => (wanted.has(id) ? required(next.next().value) : id));
}

export function laneOf(lanes: readonly Lane[], item: UniqueIdentifier): Lane | undefined {
  return lanes.find((lane) => lane.items.includes(String(item)));
}

export function movedAcross({
  lanes,
  item,
  to,
  index,
}: {
  lanes: readonly Lane[];
  item: string;
  to: string;
  index: number;
}): Lane[] {
  return lanes.map((lane) => {
    const items = lane.items.filter((id) => id !== item);
    if (lane.id === to) {
      items.splice(index, 0, item);
    }
    return { ...lane, items };
  });
}

export function steppedBy({
  lanes,
  item,
  by,
}: {
  lanes: readonly Lane[];
  item: string;
  by: -1 | 1;
}): Lane[] | null {
  const from = required(laneOf(lanes, item));
  const within = movedBy({ ids: from.items, id: item, by });
  if (within) {
    return lanes.map((lane) => (lane === from ? { ...lane, items: within } : lane));
  }
  const next = lanes[lanes.indexOf(from) + by];
  if (!next) {
    return null;
  }
  return movedAcross({ lanes, item, to: next.id, index: by === -1 ? next.items.length : 0 });
}

interface DraggedOverInput {
  lanes: readonly Lane[];
  item: UniqueIdentifier;
  over: UniqueIdentifier | null;
}

export function draggedOver({ lanes, item, over }: DraggedOverInput): Lane[] {
  const from = laneOf(lanes, item);
  const to =
    lanes.find((lane) => lane.id === over) ?? (over === null ? undefined : laneOf(lanes, over));
  if (!from || !to || from === to) {
    return [...lanes];
  }
  const index = to.id === over ? to.items.length : to.items.indexOf(String(over));
  return movedAcross({ lanes, item: String(item), to: to.id, index });
}

export function droppedOn({
  lanes,
  item,
  over,
}: {
  lanes: readonly Lane[];
  item: UniqueIdentifier;
  over: UniqueIdentifier;
}): Lane[] {
  return lanes.map((lane) =>
    lane.items.includes(String(item)) && lane.items.includes(String(over))
      ? {
          ...lane,
          items: arrayMove(
            lane.items,
            lane.items.indexOf(String(item)),
            lane.items.indexOf(String(over)),
          ),
        }
      : lane,
  );
}

export function laneCollisions(lanes: readonly Lane[]): CollisionDetection {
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
    const items = required(lanes.find((lane) => lane.id === under.id)).items;
    const inLane = itemTargets.filter((container) => items.includes(String(container.id)));
    return inLane.length > 0
      ? closestCenter({ ...arguments_, droppableContainers: inLane })
      : [under];
  };
}
