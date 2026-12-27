import { useState } from 'react';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';

export function useSlideIn(onClosed?: () => void) {
  const [settled, setSettled] = useState(false);
  const isNarrow = !useIsAtLeast('md');
  const onOpenChanged = (isOpened: boolean) => {
    setSettled(isOpened);
    if (!isOpened) {
      onClosed?.();
    }
  };
  return { settled, onOpenChanged, isNarrow };
}
