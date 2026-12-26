import { useLayoutEffect, useRef, useState } from 'react';

export function usePageTable() {
  const wrap = useRef<HTMLDivElement>(null);
  const [isFitting, setIsFitting] = useState(false);
  useLayoutEffect(() => {
    const around = wrap.current;
    const table = around?.querySelector('table');
    if (!around || !table) {
      return;
    }
    const measure = () => {
      setIsFitting(table.offsetWidth <= around.offsetWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(around);
    observer.observe(table);
    return () => {
      observer.disconnect();
    };
  }, []);
  return { wrap, isFitting };
}
