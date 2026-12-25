import { Button, Flex } from 'antd';
import { startTransition, useEffect, useRef, useState } from 'react';

/** Rows drawn at a time: a screenful or so. */
export const ROWS_AT_ONCE = 25;

/**
 * How many of a list's rows to draw: a screenful at first, and more on
 * request, so opening a long list, or leaving it, never waits for every
 * row. It starts again from the top when `restart` changes, such as a search.
 */
export function useDrawnRows(restart: unknown = null) {
  const [drawn, setDrawn] = useState(ROWS_AT_ONCE);
  const [from, setFrom] = useState(restart);
  if (from !== restart) {
    setFrom(restart);
    setDrawn(ROWS_AT_ONCE);
  }
  // As a transition, so pressing a link meanwhile goes first.
  const showMore = () => {
    startTransition(() => {
      setDrawn((count) => count + ROWS_AT_ONCE);
    });
  };
  return { drawn, showMore };
}

/**
 * Shows more as you near the end of a list. The list only grows while its
 * end is within a screen or so of what you can see, never on its own.
 */
export function MoreRows({ more, loading = false, onMore }: { more: boolean; loading?: boolean; onMore: () => void }) {
  const sentinel = useRef<HTMLDivElement>(null);

  // Watched afresh after each addition, so it stops once the end is out of reach.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !more || loading || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onMore();
      },
      { rootMargin: '600px' },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  });

  if (!more) return null;
  return (
    <Flex justify="center" ref={sentinel}>
      <Button loading={loading} onClick={onMore}>
        Load more
      </Button>
    </Flex>
  );
}
