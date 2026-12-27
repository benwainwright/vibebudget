import type { Meta, StoryObj } from '@storybook/react-vite';
import { type PayeeSummary } from '@budget/core';
import { PayeesPage } from '#src/pages/PayeesPage/PayeesPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { LAST_WEEK } from '#stories/support/sample-money.ts';

const shop = ({ name, count }: Pick<PayeeSummary, 'name' | 'count'>): PayeeSummary => ({
  name,
  count,
  lastDate: LAST_WEEK,
  renamedFrom: 0,
  tags: [],
});

const ALIKE = [
  shop({ name: 'Corner Shop', count: 14 }),
  shop({ name: 'Corner Shop Ltd', count: 2 }),
];

const meta = {
  component: PayeesPage,
  parameters: onPage({ at: '/settings/payees' }),
} satisfies Meta<typeof PayeesPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {
  parameters: onPage({ replies: { 'GET /api/payees/similar': [ALIKE] } }),
};

export const Empty: Story = { parameters: onPage({ replies: { 'GET /api/payees': [] } }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/payees': DOWN } }) };
