import { useLayoutEffect, useRef } from 'react';

export function useNewestInView(months: readonly string[]) {
  const within = useRef<HTMLDivElement>(null);
  const shown = months.join(' ');
  useLayoutEffect(() => {
    const wrap = within.current?.querySelector('.app-table-wrap');
    const names = wrap?.querySelector<HTMLElement>('th.sticky-left');
    const newest = wrap?.querySelector<HTMLElement>('th[data-newest="true"]');
    if (wrap && names && newest) {
      wrap.scrollLeft = newest.offsetLeft - names.offsetWidth;
    }
  }, [shown]);
  return within;
}
