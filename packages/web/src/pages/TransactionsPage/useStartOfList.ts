import { useContext, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { Returning } from '#src/components/core/FirstRows/returning-context.ts';

export function useStartOfList(searched: string) {
  const start = useRef<HTMLDivElement>(null);
  const isReturning = useContext(Returning);
  const showStart = useEffectEvent(() => {
    if (!isReturning) {
      start.current?.scrollIntoView({ block: 'nearest' });
    }
  });
  useLayoutEffect(() => {
    showStart();
  }, [searched]);
  return start;
}
