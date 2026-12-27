import type { Meta, StoryObj } from '@storybook/react-vite';
import { addMonths } from '@budget/core';
import { BudgetPage } from '#src/pages/BudgetPage/BudgetPage.tsx';
import { BUDGET_DOWN, NEW_BUDGET, OVERSPENT } from '#stories/support/budget-replies.ts';
import { onPage } from '#stories/support/on-page.ts';
import { THIS_MONTH } from '#stories/support/sample-money.ts';

const meta = {
  component: BudgetPage,
  parameters: onPage({ at: '/budget', path: '/budget/:month?' }),
} satisfies Meta<typeof BudgetPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Overspent: Story = { parameters: onPage({ replies: OVERSPENT }) };

export const NextMonth: Story = {
  parameters: onPage({ at: `/budget/${addMonths(THIS_MONTH, 1)}` }),
};

export const Empty: Story = { parameters: onPage({ replies: NEW_BUDGET }) };

export const Failed: Story = { parameters: onPage({ replies: BUDGET_DOWN }) };
