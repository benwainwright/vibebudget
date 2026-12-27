import type { Meta, StoryObj } from '@storybook/react-vite';
import { ScheduledPayments } from '#src/components/features/budget/ScheduledPayments/ScheduledPayments.tsx';
import { NEXT_WEEK } from '#stories/support/sample-money.ts';

const DUE = {
  recurringId: 'power',
  name: 'Power Company',
  date: NEXT_WEEK,
  amount: -8500,
  status: 'due' as const,
};

const meta = {
  component: ScheduledPayments,
  args: { name: 'Gas and electricity', payments: [DUE] },
} satisfies Meta<typeof ScheduledPayments>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Due: Story = {};

export const Late: Story = { args: { payments: [{ ...DUE, status: 'late' }] } };

export const Paid: Story = { args: { payments: [{ ...DUE, status: 'paid' }] } };
