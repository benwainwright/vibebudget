import { listFirstRows, type FirstRowsInput } from './first-rows.ts';
import { useIsAllDrawn } from './useIsAllDrawn.ts';

const SHORTEST_ROW_PX = 32;

const countRowsOnScreen = () => Math.ceil(window.innerHeight / SHORTEST_ROW_PX);

export function useFirstRows<Value>(input: Omit<FirstRowsInput<Value>, 'count'>): readonly Value[] {
  return useIsAllDrawn() ? input.items : listFirstRows({ ...input, count: countRowsOnScreen() });
}
