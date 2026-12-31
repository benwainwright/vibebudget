import { requirePresent } from '@budget/core';
import { useContext } from 'react';
import { LanesContext } from '#src/components/core/Sortable/contexts.ts';

export function useSortableLane(id: string) {
  const { lanes, step } = requirePresent(useContext(LanesContext));
  return { items: requirePresent(lanes.find((lane) => lane.id === id)).items, step };
}
