import type { Meta, StoryObj } from '@storybook/react-vite';
import { OverduePayment } from '#src/components/domain/payments/OverduePayment/OverduePayment.tsx';
import { LAST_WEEK } from '#stories/support/sample-money.ts';

const meta = {
  component: OverduePayment,
  args: {
    payment: {
      recurringId: 'phone',
      name: 'Phone Company',
      date: LAST_WEEK,
      amount: -1200,
      status: 'late',
    },
  },
} satisfies Meta<typeof OverduePayment>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
