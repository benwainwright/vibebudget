import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CategorySummary } from '#src/components/features/budget/CategorySummary/CategorySummary.tsx';
import { THIS_BUDGET } from '#stories/support/sample-budget.ts';
import { FOOD, HOLIDAYS } from '#stories/support/sample-lines.ts';

const meta = {
  component: CategorySummary,
  args: { budget: THIS_BUDGET, categories: [FOOD, HOLIDAYS], onClear: fn() },
} satisfies Meta<typeof CategorySummary>;

export default meta;

type Story = StoryObj<typeof meta>;

export const TwoChosen: Story = {};

export const SomeInCash: Story = { args: { categories: [{ ...FOOD, cashActivity: -1200 }] } };

export const NothingChosen: Story = { args: { categories: [] } };
