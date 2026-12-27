import type { Meta, StoryObj } from '@storybook/react-vite';
import { required } from '@budget/core';
import { ChangePayment } from '#src/components/domain/payments/ChangePayment/ChangePayment.tsx';
import { UPCOMING } from '#stories/support/sample-budget.ts';

const meta = {
  component: ChangePayment,
  args: { payment: required(UPCOMING[0]) },
} satisfies Meta<typeof ChangePayment>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
