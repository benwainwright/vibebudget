import { useContext, useRef, useEffect } from 'react';
import { Settled } from '#src/components/core/SlideIn/useSettled.ts';

export function useFocusOnceOpen(isWanted: boolean) {
  const isSettled = useContext(Settled);
  const wantedAtFirst = useRef(isWanted);
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isSettled && wantedAtFirst.current) {
      field.current?.querySelector('input')?.focus({ preventScroll: true });
    }
  }, [isSettled]);
  return { field };
}
