import type { Meta, StoryObj } from '@storybook/react-vite';
import { HeaderBalance } from '#src/components/domain/monzo/HeaderBalance.tsx';
import { CURRENT_ACCOUNT } from '#stories/support/sample-money.ts';

const meta = {
  component: HeaderBalance,
  args: { account: CURRENT_ACCOUNT },
} satisfies Meta<typeof HeaderBalance>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const NotKnownYet: Story = { args: { account: undefined } };
