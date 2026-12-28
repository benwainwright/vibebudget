import type { Meta, StoryObj } from '@storybook/react-vite';
import { AmountsTable } from '#src/components/features/history/AmountsTable/AmountsTable.tsx';

const meta = {
  component: AmountsTable,
  args: {
    title: 'Scheduled payments',
    columns: ['Category', 'Payment', 'Assigned'],
    rows: [
      { name: 'Rent', detail: 'Landlord, £950.00 due 28 Dec', amount: 95_000 },
      { name: 'Gym', detail: 'Gym, £35.00 due 30 Dec', amount: 2000, warning: '£15.00 still short' },
    ],
    total: 97_000,
  },
} satisfies Meta<typeof AmountsTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const WithoutDetails: Story = {
  args: {
    title: 'Put back in Ready to Assign',
    columns: ['Category', 'Put back'],
    rows: [
      { name: 'Going out', amount: 1500 },
      { name: 'Holidays', amount: 4000 },
    ],
    total: 5500,
  },
};
