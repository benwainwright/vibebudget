import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MoneyInput } from '#src/components/domain/money/MoneyInput/MoneyInput.tsx';

const meta = {
  component: MoneyInput,
  args: { label: 'Assigned to Rent', value: 95_000, onCommit: fn() },
} satisfies Meta<typeof MoneyInput>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Disabled: Story = { args: { disabled: true } };
