import { Button, Flex } from 'antd';
import { startTransition, useEffect, useRef, useState } from 'react';

export const ROWS_AT_ONCE = 25;

export function useDrawnRows(restart: unknown = null) {
  const [drawn, setDrawn] = useState(ROWS_AT_ONCE);
  const [from, setFrom] = useState(restart);
  if (from !== restart) {
    setFrom(restart);
    setDrawn(ROWS_AT_ONCE);
  }
  const showMore = () => {
    startTransition(() => {
      setDrawn((count) => count + ROWS_AT_ONCE);
    });
  };
  return { drawn, showMore };
}

export function MoreRows({ more, loading = false, onMore }: { more: boolean; loading?: boolean; onMore: () => void }) {
  const sentinel = useRef<HTMLDivElement>(null);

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
