import { useDragSensors } from '../useDragSensors.ts';
import { useState } from 'react';
import { type Lane, steppedBy } from '../lanes.ts';
import { type UniqueIdentifier } from '@dnd-kit/core';
import { type SortableLanesProperties } from './SortableLanes.tsx';

export function useSortableLanes({ lanes, onMoveItem }: Pick<SortableLanesProperties, 'lanes' | 'onMoveItem'>) {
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
  return { sensors, drag, setDrag, shown, laneIds, isLane, isChanged, step };
}
