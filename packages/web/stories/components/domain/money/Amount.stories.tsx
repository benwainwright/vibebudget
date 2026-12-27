import type { Meta, StoryObj } from '@storybook/react-vite';
import { Amount } from '#src/components/domain/money/Amount.tsx';

const meta = {
  component: Amount,
  args: { value: 125_000 },
} satisfies Meta<typeof Amount>;

export default meta;

type Story = StoryObj<typeof meta>;

export const MoneyIn: Story = {};

export const MoneyOut: Story = { args: { value: -4599 } };

export const Nothing: Story = { args: { value: 0 } };

export const Strong: Story = { args: { strong: true } };
