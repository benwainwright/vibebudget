import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { MoreRows } from '#src/components/core/MoreRows/MoreRows.tsx';
import { EmptyList } from './EmptyList.tsx';
import { describeFoundText } from './found-text.ts';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type EndOfListProperties = Readonly<
  Pick<
    ReturnType<typeof useTransactionsPage>,
    'transactions' | 'isLoading' | 'rows' | 'hasMore' | 'drawMore' | 'queryText' | 'search' | 'shown' | 'isSearching'
  >
>;

export function EndOfList({ transactions, isLoading, rows, hasMore, drawMore, ...list }: EndOfListProperties) {
  return (
    <>
      <Announced text={describeFoundText({ isLoading, count: rows.length, hasMore, queryText: list.queryText })} />
      {isLoading && <Loading />}
      <MoreRows more={hasMore} loading={transactions.isFetchingNextPage} hasFailed={transactions.isFetchNextPageError} onMore={drawMore} />
      {transactions.data && !isLoading && rows.length === 0 && <EmptyList {...list} />}
    </>
  );
}
