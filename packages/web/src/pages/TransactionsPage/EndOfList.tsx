import { hasText } from '@budget/core';
import { Loading } from '#src/components/Loading.tsx';
import { MoreRows } from '#src/components/MoreRows/MoreRows.tsx';
import { Muted } from '#src/components/Muted.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

interface EndOfListProperties extends Pick<ReturnType<typeof useTransactionsPage>, 'transactions' | 'rows' | 'hasMore' | 'drawMore'> {
  readonly pot: string | undefined;
}

export function EndOfList({ transactions, rows, hasMore, drawMore, pot }: Readonly<EndOfListProperties>) {
  return (
    <>
      {transactions.isPending && <Loading />}
      <MoreRows more={hasMore} loading={transactions.isFetchingNextPage} onMore={drawMore} />
      {transactions.data && rows.length === 0 && (
        <Muted>{hasText(pot) ? 'No money has moved in or out of this pot yet.' : 'No transactions.'}</Muted>
      )}
    </>
  );
}
