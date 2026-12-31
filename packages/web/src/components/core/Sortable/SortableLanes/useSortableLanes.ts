import { requirePresent } from '@budget/core';
import { findLaneOf, findSteppedBy } from '#src/components/core/Sortable/lanes.ts';
import { useDragSensors } from '#src/components/core/Sortable/useDragSensors.ts';
import { useLaneDragging, type LanesInput } from './useLaneDragging.ts';

export function useSortableLanes({ lanes, onMoveItem, onReorderLanes }: LanesInput) {
  const sensors = useDragSensors();
  const { drag, shown, laneIds, handlers } = useLaneDragging({ lanes, onMoveItem, onReorderLanes });
  const step = (item: string, by: -1 | 1) => {
    const next = findSteppedBy({ lanes, item, by });
    if (next === null) {
      return null;
    }
    onMoveItem(item, next);
    const { items, name } = requirePresent(findLaneOf(next, item));
    return { position: items.indexOf(item) + 1, of: items.length, within: name };
  };
  return { drag, shown, laneIds, step, dragging: { sensors, ...handlers } };
}
