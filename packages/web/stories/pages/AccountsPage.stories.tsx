import type { Meta, StoryObj } from '@storybook/react-vite';
import { type LinkedBank } from '@budget/core';
import { AccountsPage } from '#src/pages/AccountsPage/AccountsPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { ACCOUNTS, CURRENT_ACCOUNT, TODAY } from '#stories/support/sample-money.ts';

const linkedAs = (status: LinkedBank['status']) => [
  {
    ...CURRENT_ACCOUNT,
    bank: { status, lastSyncedAt: `${TODAY}T08:00:00Z`, accessExpiresAt: null },
  },
  ...ACCOUNTS.slice(1),
];

const meta = {
  component: AccountsPage,
  parameters: onPage({ at: '/settings/accounts' }),
} satisfies Meta<typeof AccountsPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const MonzoLinked: Story = {
  parameters: onPage({ replies: { 'GET /api/accounts': linkedAs('linked') } }),
};

export const MonzoNeedsReconnecting: Story = {
  parameters: onPage({ replies: { 'GET /api/accounts': linkedAs('expired') } }),
};

export const Empty: Story = { parameters: onPage({ replies: { 'GET /api/accounts': [] } }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/accounts': DOWN } }) };
