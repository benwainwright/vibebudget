import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { MoreRows } from '#src/components/core/MoreRows/MoreRows.tsx';
import { EmptyList } from './EmptyList.tsx';
import { foundText } from './found-text.ts';
import type { useTransactionsPage } from './useTransactionsPage.ts';

interface EndOfListProperties extends Pick<
  ReturnType<typeof useTransactionsPage>,
  'transactions' | 'isLoading' | 'rows' | 'hasMore' | 'drawMore' | 'queryText' | 'search' | 'shown'
> {
  readonly isPot: boolean;
}

export function EndOfList({
  transactions,
  isLoading,
  rows,
  hasMore,
  drawMore,
  ...list
}: Readonly<EndOfListProperties>) {
  return (
    <>
      <Announced
        text={foundText({ isLoading, count: rows.length, hasMore, queryText: list.queryText })}
      />
      {isLoading && <Loading />}
      <MoreRows more={hasMore} loading={transactions.isFetchingNextPage} onMore={drawMore} />
      {transactions.data && !isLoading && rows.length === 0 && <EmptyList {...list} />}
    </>
  );
}
