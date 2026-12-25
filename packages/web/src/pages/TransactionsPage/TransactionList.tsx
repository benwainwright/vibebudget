import { TransactionTable } from '../../components/TransactionTable/TransactionTable.tsx';
import { PickAll } from './PickAll.tsx';
import { TransactionEntries } from './TransactionEntries.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type TransactionListProperties = Readonly<
  Pick<
    ReturnType<typeof useTransactionsPage>,
    'sort' | 'order' | 'sortBy' | 'selected' | 'shownRows' | 'pick' | 'pendingRows' | 'context' | 'shownEntries' | 'openDays' | 'toggleDay'
  >
>;

export function TransactionList({ sort, order, sortBy, selected, shownRows, pick, context, ...rows }: TransactionListProperties) {
  return (
    <TransactionTable
      showAccount={context.showAccount}
      showBalance={context.showBalance}
      sort={sort}
      order={order}
      onSort={sortBy}
      pickAll={<PickAll selected={selected} shownRows={shownRows} pick={pick} />}
    >
      <TransactionEntries {...rows} context={context} />
    </TransactionTable>
  );
}
