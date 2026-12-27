import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SettleButton } from '#src/components/domain/transactions/SettleButton.tsx';

const meta = {
  component: SettleButton,
  args: {
    payment: {
      accountId: 'current',
      importId: 'pending-1',
      date: '2027-01-12',
      amount: -1250,
      payee: 'Corner Shop',
      memo: '',
      categoryId: null,
      transferAccountId: null,
      chosen: false,
      recurringId: null,
    },
    onSettle: fn(),
  },
} satisfies Meta<typeof SettleButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
