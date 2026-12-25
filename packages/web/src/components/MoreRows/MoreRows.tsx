import { useRef, useEffect } from 'react';
import { Flex, Button } from 'antd';

interface MoreRowsProperties {
  readonly more: boolean;
  readonly loading?: boolean;
  readonly onMore: () => void;
}

export function MoreRows({ more, loading = false, onMore }: MoreRowsProperties) {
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
