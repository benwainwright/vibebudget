import { useContext, useRef, useEffect } from 'react';
import { Settled } from '#src/components/core/SlideIn/useSettled.ts';

export function useFocusOnceOpen() {
  const isSettled = useContext(Settled);
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isSettled) {
      field.current?.querySelector('input')?.focus({ preventScroll: true });
    }
  }, [isSettled]);
  return { field };
}
