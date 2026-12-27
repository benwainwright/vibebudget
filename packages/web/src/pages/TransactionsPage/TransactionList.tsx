import { TransactionTable } from '#src/components/domain/transactions/TransactionTable/TransactionTable.tsx';
import { PickAll } from '#src/components/core/PickAll.tsx';
import { idsOf } from '#src/lib/ids-of.ts';
import { TransactionEntries } from './TransactionEntries.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type TransactionListProperties = Readonly<
  Pick<
    ReturnType<typeof useTransactionsPage>,
    | 'sort'
    | 'order'
    | 'sortBy'
    | 'selected'
    | 'shownRows'
    | 'pick'
    | 'pendingRows'
    | 'context'
    | 'shownEntries'
    | 'openDays'
    | 'toggleDay'
    | 'columnChoice'
  >
>;

export function TransactionList({
  sort,
  order,
  sortBy,
  selected,
  shownRows,
  pick,
  context,
  columnChoice,
  ...rows
}: TransactionListProperties) {
  return (
    <TransactionTable
      layout={context.layout}
      columns={context.columns}
      hasMenu={!context.hasMouse}
      widths={columnChoice.widths}
      onResize={columnChoice.resize}
      sorting={{ sort, order, onSort: sortBy }}
      pickAll={<PickAll shown={idsOf(shownRows)} picked={idsOf(selected)} pick={pick} />}
    >
      <TransactionEntries {...rows} context={context} />
    </TransactionTable>
  );
}
