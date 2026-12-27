import type { Meta, StoryObj } from '@storybook/react-vite';
import { BudgetBalance } from '#src/components/domain/forecast/BudgetBalance/BudgetBalance.tsx';

const meta = {
  component: BudgetBalance,
  args: {
    funding: {
      to: '2027-12-31',
      balances: true,
      gaps: [],
      trend: { from: '2027-02', to: '2027-12', start: 100_000, end: 140_000, perMonth: 4000 },
    },
  },
} satisfies Meta<typeof BudgetBalance>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Balances: Story = {};

export const DoesNotBalance: Story = {
  args: {
    funding: {
      to: '2027-12-31',
      balances: false,
      gaps: [
        { date: '2027-03-01', name: 'Rent', kind: 'scheduled', short: 12_000 },
        { date: '2027-06-01', name: 'Holidays', kind: 'target', short: 30_000 },
      ],
      trend: { from: '2027-02', to: '2027-12', start: 100_000, end: 60_000, perMonth: -4000 },
    },
  },
};
