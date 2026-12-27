import type { Meta, StoryObj } from '@storybook/react-vite';
import { PotPage } from '#src/pages/PotPage/PotPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { ACCOUNTS, CURRENT_ACCOUNT, transaction } from '#stories/support/sample-money.ts';

const SPENDING = transaction({
  id: 'power',
  accountId: 'bills-pot',
  payee: 'Power Company',
  amount: -8500,
  categoryId: 'power',
  balance: 8000,
});

const BILLS = {
  ...CURRENT_ACCOUNT,
  id: 'bills-pot',
  name: 'Bills',
  balance: 8000,
  bankBalance: 8000,
  pot: { accountId: CURRENT_ACCOUNT.id, potId: 'pot-bills', spentOn: null },
};

const SPENT = {
  'GET /api/accounts': [...ACCOUNTS, BILLS],
  'GET /api/transactions': { items: [SPENDING], nextCursor: null },
  'GET /api/transactions/awaiting': [],
  'GET /api/pending': [],
};

const meta = {
  component: PotPage,
  parameters: onPage({ at: '/pots/current/pot-bills', path: '/pots/:accountId/:potId' }),
} satisfies Meta<typeof PotPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = { parameters: onPage({ replies: SPENT }) };

export const NotSyncedYet: Story = {};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/accounts': DOWN } }) };
