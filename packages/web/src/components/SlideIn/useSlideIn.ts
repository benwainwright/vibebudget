import { useState } from 'react';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useSlideIn() {
  const [settled, setSettled] = useState(false);
  const isNarrow = !useIsAtLeast('md');
  return { settled, setSettled, isNarrow };
}
