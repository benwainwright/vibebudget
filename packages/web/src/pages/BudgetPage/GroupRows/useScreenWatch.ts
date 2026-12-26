import { useEffect, useState } from 'react';

const NEARBY = '200px';

export function useScreenWatch() {
  const [element, watch] = useState<Element | null>(null);
  const [isOnScreen, setIsOnScreen] = useState(true);
  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setIsOnScreen(entries.at(-1)?.isIntersecting === true);
      },
      { rootMargin: NEARBY },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return { isOnScreen, watch };
}
