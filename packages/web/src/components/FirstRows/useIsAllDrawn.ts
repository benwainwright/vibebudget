import { useContext, useDeferredValue } from 'react';
import { Returning } from './returning-context.ts';

export function useIsAllDrawn(): boolean {
  return useDeferredValue(true, useContext(Returning));
}
