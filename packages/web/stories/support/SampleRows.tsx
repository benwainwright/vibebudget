import type { ReactNode } from 'react';
import { fn } from 'storybook/test';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { useTransactionActions } from '#src/components/domain/transactions/TransactionRow/useTransactionActions.ts';
import { listShownColumns } from '#src/components/domain/transactions/TransactionTable/columns.ts';
import { TransactionTable } from '#src/components/domain/transactions/TransactionTable/TransactionTable.tsx';
import { useListLayout } from '#src/components/domain/transactions/TransactionTable/useListLayout.ts';
import { useHasMouse } from '#src/lib/useHasMouse.ts';
import { ACCOUNTS, CATEGORIES } from './sample-money.ts';

interface SampleRowsProperties {
  readonly children: (context: RowContext) => ReactNode;
}

const HANDLERS = {
  onTag: fn(),
  onPayeeTag: fn(),
  onPayee: fn(),
  onDialog: fn(),
  onMenu: fn(),
  onPick: fn(),
  openPayee: fn(),
  onTagPayee: fn(),
};

const NAMES = {
  accounts: ACCOUNTS,
  accountName: new Map(ACCOUNTS.map(({ id, name }) => [id, name])),
  scheduleName: new Map([['rent', 'Landlord']]),
  categories: CATEGORIES,
  payees: new Map([['Landlord', ['home']]]),
  picked: new Set<string>(),
  tagging: null,
};

export function SampleRows({ children }: SampleRowsProperties) {
  const layout = useListLayout();
  const hasMouse = useHasMouse();
  const actions = useTransactionActions();
  const columns = listShownColumns({ layout, hidden: [], hasAccount: false, hasBalance: true });
  return (
    <TransactionTable
      layout={layout}
      columns={columns}
      hasMenu={!hasMouse}
      widths={{}}
      onResize={fn()}
      sorting={{ sort: 'date', order: 'desc', onSort: fn() }}
      pickAll={null}
    >
      {children({
        layout,
        columns,
        hasMouse,
        actions,
        ...NAMES,
        ...HANDLERS,
      })}
    </TransactionTable>
  );
}
