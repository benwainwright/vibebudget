import { TransactionTable } from '../../../components/TransactionTable/TransactionTable.tsx';
import { PickAll } from '../PickAll/PickAll.tsx';
import { TransactionEntries } from '../TransactionEntries/TransactionEntries.tsx';
import type { useTransactionsPage } from '../useTransactionsPage.ts';

type TransactionListProperties = Readonly<
  Pick<
    ReturnType<typeof useTransactionsPage>,
    | 'accountId'
    | 'isShowBalance'
    | 'sort'
    | 'order'
    | 'sortBy'
    | 'isAllShownPicked'
    | 'selected'
    | 'shownRows'
    | 'pick'
    | 'pendingRows'
    | 'context'
    | 'shownEntries'
    | 'openDays'
    | 'toggleDay'
  >
>;

export function TransactionList({
  accountId,
  isShowBalance,
  sort,
  order,
  sortBy,
  isAllShownPicked,
  selected,
  shownRows,
  pick,
  pendingRows,
  context,
  shownEntries,
  openDays,
  toggleDay,
}: TransactionListProperties) {
  return (
    <TransactionTable
      showAccount={!accountId}
      showBalance={isShowBalance}
      sort={sort}
      order={order}
      onSort={sortBy}
      pickAll={<PickAll isAllShownPicked={isAllShownPicked} selected={selected} shownRows={shownRows} pick={pick} />}
    >
      <TransactionEntries
        pendingRows={pendingRows}
        context={context}
        shownEntries={shownEntries}
        openDays={openDays}
        toggleDay={toggleDay}
      />
    </TransactionTable>
  );
}
