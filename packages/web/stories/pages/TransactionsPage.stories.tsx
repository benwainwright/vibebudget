import type { Meta, StoryObj } from '@storybook/react-vite';
import { TransactionsPage } from '#src/pages/TransactionsPage/TransactionsPage.tsx';
import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { SHOPPING } from '#stories/support/sample-money.ts';

const NOTHING = {
  'GET /api/transactions': { items: [], nextCursor: null },
  'GET /api/transactions/awaiting': [],
  'GET /api/pending': [],
};

const FOUND = { ...NOTHING, 'GET /api/transactions': { items: [SHOPPING], nextCursor: null } };

const meta = {
  component: TransactionsPage,
  parameters: onPage({ at: '/transactions' }),
} satisfies Meta<typeof TransactionsPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Searching: Story = {
  parameters: onPage({
    at: `/transactions?${new URLSearchParams({ [SEARCH_PARAMETER]: 'payee ~~ "corner shop"' })}`,
    replies: FOUND,
  }),
};

export const NothingFound: Story = {
  parameters: onPage({ at: '/transactions?q=zebra', replies: NOTHING }),
};

export const Empty: Story = { parameters: onPage({ replies: NOTHING }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/transactions': DOWN } }) };
