import { MoreRows } from '../../../components/MoreRows/MoreRows.tsx';
import type { useTransactionsPage } from '../useTransactionsPage.ts';

type MoreTransactionsProperties = Readonly<Pick<ReturnType<typeof useTransactionsPage>, 'drawn' | 'entries' | 'transactions' | 'showMore'>>;

export function MoreTransactions({ drawn, entries, transactions, showMore }: MoreTransactionsProperties) {
  return (
    <MoreRows
      more={drawn < entries.length || transactions.hasNextPage}
      loading={transactions.isFetchingNextPage}
      onMore={() => {
        drawn < entries.length ? showMore() : void transactions.fetchNextPage();
      }}
    />
  );
}
