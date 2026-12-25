import { useContext, useDeferredValue } from 'react';
import { firstRows, type FirstRowsInput } from './first-rows.ts';
import { Returning } from './returning-context.ts';

export function useFirstRows<T>(input: FirstRowsInput<T>): readonly T[] {
  const isAllDrawn = useDeferredValue(true, useContext(Returning));
  return isAllDrawn ? input.items : firstRows(input);
}
