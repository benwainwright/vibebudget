import type { Meta, StoryObj } from '@storybook/react-vite';
import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';

const meta = { component: AmountOrDash, args: { amount: 4599 } } satisfies Meta<
  typeof AmountOrDash
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Nothing: Story = { args: { amount: 0 } };
