import { useLayoutEffect, useRef } from 'react';

export function useNewestInView(months: readonly string[]) {
  const wrap = useRef<HTMLDivElement>(null);
  const shown = months.join(' ');
  useLayoutEffect(() => {
    const names = wrap.current?.querySelector<HTMLElement>('th.sticky-left');
    const newest = wrap.current?.querySelector<HTMLElement>('th[data-newest="true"]');
    if (names && newest && wrap.current) {
      wrap.current.scrollLeft = newest.offsetLeft - names.offsetWidth;
    }
  }, [shown]);
  return wrap;
}
