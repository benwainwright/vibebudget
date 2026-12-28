import type { Meta, StoryObj } from '@storybook/react-vite';
import { UpcomingPayments } from '#src/components/domain/payments/UpcomingPayments/UpcomingPayments.tsx';
import { UPCOMING } from '#stories/support/sample-budget.ts';

const meta = {
  component: UpcomingPayments,
  args: { payments: UPCOMING },
} satisfies Meta<typeof UpcomingPayments>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Divided: Story = { args: { isDivided: true } };
