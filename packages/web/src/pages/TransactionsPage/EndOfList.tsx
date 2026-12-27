import { hasText } from '@budget/core';
import { Announced } from '#src/components/Announced/Announced.tsx';
import { Loading } from '#src/components/Loading.tsx';
import { MoreRows } from '#src/components/MoreRows/MoreRows.tsx';
import { EmptyList } from './EmptyList.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

interface EndOfListProperties extends Pick<
  ReturnType<typeof useTransactionsPage>,
  'transactions' | 'isLoading' | 'rows' | 'hasMore' | 'drawMore' | 'queryText' | 'search' | 'shown'
> {
  readonly isPot: boolean;
}

interface Found {
  readonly isLoading: boolean;
  readonly count: number;
  readonly hasMore: boolean;
  readonly queryText: string;
}

function foundText({ isLoading, count, hasMore, queryText }: Found) {
  if (isLoading || count === 0 || !hasText(queryText)) {
    return '';
  }
  return hasMore ? `Showing the first ${String(count)} transactions` : `Showing ${String(count)} transactions`;
}

export function EndOfList({ transactions, isLoading, rows, hasMore, drawMore, ...list }: Readonly<EndOfListProperties>) {
  return (
    <>
      <Announced text={foundText({ isLoading, count: rows.length, hasMore, queryText: list.queryText })} />
      {isLoading && <Loading />}
      <MoreRows more={hasMore} loading={transactions.isFetchingNextPage} onMore={drawMore} />
      {transactions.data && !isLoading && rows.length === 0 && <EmptyList {...list} />}
    </>
  );
}
