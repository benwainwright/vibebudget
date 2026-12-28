import { useLayoutEffect, useRef } from 'react';

export function useSearchBar() {
  const page = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [around, element] = [page.current, bar.current];
    if (!around || !element) {
      return;
    }
    const observer = new ResizeObserver(() => {
      around.style.setProperty('--search-bar-height', `${String(element.getBoundingClientRect().height)}px`);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);
  return { page, bar };
}
