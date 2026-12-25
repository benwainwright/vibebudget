import { useEffect, useRef } from 'react';
import type { MoreRowsProperties } from './MoreRows.tsx';

const NEARBY = '600px';

function watchForNearby(element: Element, onNear: () => void) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onNear();
      }
    },
    { rootMargin: NEARBY },
  );
  observer.observe(element);
  return () => {
    observer.disconnect();
  };
}

export function useLoadWhenNear({ more, loading = false, onMore }: MoreRowsProperties) {
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !more || loading || typeof IntersectionObserver === 'undefined') {
      return;
    }
    return watchForNearby(element, onMore);
  });
  return sentinel;
}
