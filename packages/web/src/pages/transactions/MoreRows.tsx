import { Button, Flex } from 'antd';
import { useEffect, useRef } from 'react';
import type { useTransactions } from '../../queries.ts';

/**
 * Shows more as you near the end of the list: rows already loaded first,
 * then the next page from the server. The list only grows while its end is
 * within a screen or so of what you can see, never on its own.
 */
export function MoreRows({
  transactions,
  hiddenRows,
  onShowMore,
}: {
  transactions: ReturnType<typeof useTransactions>;
  hiddenRows: boolean;
  onShowMore: () => void;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = transactions;
  const more = hiddenRows || hasNextPage;
  const next = () => (hiddenRows ? onShowMore() : void fetchNextPage());

  // Watched afresh after each addition, so it stops once the end is out of reach.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !more || isFetchingNextPage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) next();
      },
      { rootMargin: '600px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  });

  if (!more) return null;
  return (
    <Flex justify="center" ref={sentinel}>
      <Button loading={isFetchingNextPage} onClick={next}>
        Load more
      </Button>
    </Flex>
  );
}
