import type { Meta, StoryObj } from '@storybook/react-vite';
import { AutoBudgetPage } from '#src/pages/settings/AutoBudgetPage/AutoBudgetPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { POT_STATUS } from '#stories/support/sample-replies.ts';

const meta = {
  component: AutoBudgetPage,
  parameters: onPage({ at: '/settings/auto-budget' }),
} satisfies Meta<typeof AutoBudgetPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const TurnedOff: Story = {};

export const TurnedOn: Story = {
  parameters: onPage({
    replies: {
      'GET /api/pots': {
        ...POT_STATUS,
        settings: { ...POT_STATUS.settings, autoBudgetOnIncome: true },
      },
    },
  }),
};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/pots': DOWN } }) };
