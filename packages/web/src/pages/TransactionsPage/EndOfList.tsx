import { Loading } from '#src/components/Loading.tsx';
import { MoreRows } from '#src/components/MoreRows/MoreRows.tsx';
import { Muted } from '#src/components/Muted.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

interface EndOfListProperties extends Pick<
  ReturnType<typeof useTransactionsPage>,
  'transactions' | 'isLoading' | 'rows' | 'hasMore' | 'drawMore'
> {
  readonly isPot: boolean;
}

export function EndOfList({ transactions, isLoading, rows, hasMore, drawMore, isPot }: Readonly<EndOfListProperties>) {
  return (
    <>
      {isLoading && <Loading />}
      <MoreRows more={hasMore} loading={transactions.isFetchingNextPage} onMore={drawMore} />
      {transactions.data && !isLoading && rows.length === 0 && (
        <Muted>{isPot ? 'No money has moved in or out of this pot yet.' : 'No transactions.'}</Muted>
      )}
    </>
  );
}
