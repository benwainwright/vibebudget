import { firstRows, type FirstRowsInput } from './first-rows.ts';
import { useIsAllDrawn } from './useIsAllDrawn.ts';

export function useFirstRows<Value>(input: FirstRowsInput<Value>): readonly Value[] {
  return useIsAllDrawn() ? input.items : firstRows(input);
}
