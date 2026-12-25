import type { ReactNode } from 'react';
import { useIsAllDrawn } from './useIsAllDrawn.ts';

interface DrawnAfterProperties {
  readonly children: ReactNode;
}

export function DrawnAfter({ children }: DrawnAfterProperties) {
  return useIsAllDrawn() && children;
}
