import { required } from '@budget/core';
import { useContext } from 'react';
import { LanesContext } from '#src/components/core/Sortable/contexts.ts';

export function useSortableLane(id: string) {
  const { lanes, step } = required(useContext(LanesContext));
  return { items: required(lanes.find((lane) => lane.id === id)).items, step };
}
