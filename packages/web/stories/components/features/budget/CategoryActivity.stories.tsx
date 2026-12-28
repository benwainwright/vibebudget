import type { Meta, StoryObj } from '@storybook/react-vite';
import { CategoryActivity } from '#src/components/features/budget/CategoryActivity/CategoryActivity.tsx';
import { THIS_MONTH } from '#stories/support/sample-money.ts';
import { FOOD } from '#stories/support/sample-lines.ts';

const meta = {
  component: CategoryActivity,
  args: { month: THIS_MONTH, category: FOOD, disabled: false },
} satisfies Meta<typeof CategoryActivity>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const SomeInCash: Story = { args: { category: { ...FOOD, cashActivity: -1200 } } };

export const Disabled: Story = { args: { disabled: true } };
