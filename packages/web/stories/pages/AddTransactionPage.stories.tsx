import type { Meta, StoryObj } from '@storybook/react-vite';
import { AddTransactionPage } from '#src/pages/AddTransactionPage/AddTransactionPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { SHOPPING, SPLIT } from '#stories/support/sample-money.ts';

const meta = { component: AddTransactionPage, parameters: onPage({ at: '/add' }) } satisfies Meta<
  typeof AddTransactionPage
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const ChangingTheSplit: Story = {
  parameters: onPage({
    at: `/add?pair=${SPLIT.id}&with=${SHOPPING.id}`,
    replies: {
      'GET /api/transactions/awaiting': [{ ...SPLIT, source: 'manual', awaitingBank: true }],
    },
  }),
};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/accounts': DOWN } }) };
