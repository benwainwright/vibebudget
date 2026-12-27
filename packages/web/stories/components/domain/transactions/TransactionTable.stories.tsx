import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { TransactionTable } from '#src/components/domain/transactions/TransactionTable/TransactionTable.tsx';
import { SampleRows } from '#stories/support/SampleRows.tsx';
import { TRANSACTIONS } from '#stories/support/sample-money.ts';
import { TransactionRow } from '#src/components/domain/transactions/TransactionRow/TransactionRow.tsx';

const meta = {
  component: TransactionTable,
  args: {
    layout: 'table',
    columns: ['date', 'payee', 'category', 'amount'],
    hasMenu: false,
    widths: {},
    onResize: fn(),
    sorting: { sort: 'date', order: 'desc', onSort: fn() },
    pickAll: null,
    children: null,
  },
  render: () => (
    <SampleRows>
      {(context) =>
        TRANSACTIONS.map((item) => (
          <TransactionRow key={item.id} transaction={item} context={context} />
        ))
      }
    </SampleRows>
  ),
} satisfies Meta<typeof TransactionTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
