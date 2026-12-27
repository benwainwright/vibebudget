import type { Meta, StoryObj } from '@storybook/react-vite';
import { LeftAmount } from '#src/components/domain/money/LeftAmount.tsx';

const meta = {
  component: LeftAmount,
  args: { available: 5000, needs: 4000 },
} satisfies Meta<typeof LeftAmount>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Enough: Story = {};

export const NotEnough: Story = { args: { available: 2000 } };

export const Overspent: Story = { args: { available: -1500 } };

export const Nothing: Story = { args: { available: 0, needs: 0 } };
