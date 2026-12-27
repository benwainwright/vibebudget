import type { Meta, StoryObj } from '@storybook/react-vite';
import { required } from '@budget/core';
import { ChangedNote } from '#src/components/domain/payments/ChangedNote.tsx';
import { UPCOMING } from '#stories/support/sample-budget.ts';

const meta = {
  component: ChangedNote,
  args: {
    payment: {
      ...required(UPCOMING[0]),
      amount: -9000,
      usual: { amount: -8500, categoryId: 'power', isSalary: false },
    },
  },
} satisfies Meta<typeof ChangedNote>;

export default meta;

type Story = StoryObj<typeof meta>;

export const AmountChanged: Story = {};

export const SplitThisTime: Story = {
  args: {
    payment: {
      ...required(UPCOMING[0]),
      splits: [
        { categoryId: 'power', amount: -5000 },
        { categoryId: 'food', amount: -3500 },
      ],
    },
  },
};
