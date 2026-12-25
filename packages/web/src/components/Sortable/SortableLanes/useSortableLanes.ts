import { steppedBy } from '../lanes.ts';
import { useDragSensors } from '../useDragSensors.ts';
import { useLaneDragging, type LanesInput } from './useLaneDragging.ts';

export function useSortableLanes({ lanes, onMoveItem, onReorderLanes }: LanesInput) {
  const sensors = useDragSensors();
  const { drag, shown, laneIds, handlers } = useLaneDragging({ lanes, onMoveItem, onReorderLanes });
  const step = (item: string, by: -1 | 1) => {
    const next = steppedBy({ lanes, item, by });
    if (next) {
      onMoveItem(item, next);
    }
  };
  return { drag, shown, laneIds, step, dragging: { sensors, ...handlers } };
}
