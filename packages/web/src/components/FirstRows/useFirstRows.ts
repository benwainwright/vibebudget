import { firstRows, type FirstRowsInput } from './first-rows.ts';
import { useIsAllDrawn } from './useIsAllDrawn.ts';

export function useFirstRows<T>(input: FirstRowsInput<T>): readonly T[] {
  return useIsAllDrawn() ? input.items : firstRows(input);
}
