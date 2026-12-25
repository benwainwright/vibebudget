import { useContext } from 'react';
import { LanesContext } from '../contexts.ts';

export function useSortableLane() {
  const { lanes, step } = useContext(LanesContext)!;
  return { lanes, step };
}
