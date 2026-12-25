import { useRef, useEffect } from 'react';
import { Flex, Button } from 'antd';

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
