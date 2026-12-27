import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';

const meta = {
  component: DataTable,
  args: {
    label: 'Savings',
    rowKey: 'name',
    columns: [
      { title: 'Pot', dataIndex: 'name', rowScope: 'row' },
      { title: 'Balance', dataIndex: 'balance', align: 'right' },
    ],
    dataSource: [
      { name: 'Holiday', balance: '£320.00' },
      { name: 'Car', balance: '£85.50' },
    ],
  },
} satisfies Meta<typeof DataTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const HeadingsOnlySpoken: Story = { args: { isHeadSpoken: true } };

export const Empty: Story = { args: { dataSource: [], empty: 'No pots yet' } };

export const Loading: Story = { args: { isLoading: true } };
