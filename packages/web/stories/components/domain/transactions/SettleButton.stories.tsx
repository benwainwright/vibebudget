import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SettleButton } from '#src/components/domain/transactions/SettleButton.tsx';
import { PENDING } from '#stories/support/sample-money.ts';

const meta = {
  component: SettleButton,
  args: {
    payment: PENDING,
    onSettle: fn(),
  },
} satisfies Meta<typeof SettleButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
