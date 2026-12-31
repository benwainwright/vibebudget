import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReportsPage } from '#src/pages/ReportsPage/ReportsPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { THIS_MONTH } from '#stories/support/sample-money.ts';

const meta = { component: ReportsPage, parameters: onPage({ at: '/reports' }) } satisfies Meta<typeof ReportsPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ByCategory: Story = {};

export const ByPayee: Story = { parameters: onPage({ at: '/reports?tab=payees' }) };

export const Changes: Story = { parameters: onPage({ at: '/reports?tab=changes' }) };

export const Trends: Story = { parameters: onPage({ at: '/reports?tab=trends' }) };

export const RegularPayments: Story = { parameters: onPage({ at: '/reports?tab=regular' }) };

export const Empty: Story = {
  parameters: onPage({ replies: { 'GET /api/reports/spending': { months: [THIS_MONTH], rows: [], income: [] } } }),
};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/reports/spending': DOWN } }) };
