import type { Meta, StoryObj } from '@storybook/react-vite';
import { requirePresent } from '@budget/core';
import { ChangePayment } from '#src/components/domain/payments/ChangePayment/ChangePayment.tsx';
import { UPCOMING } from '#stories/support/sample-budget.ts';

const meta = {
  component: ChangePayment,
  args: { payment: requirePresent(UPCOMING[0]) },
} satisfies Meta<typeof ChangePayment>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
