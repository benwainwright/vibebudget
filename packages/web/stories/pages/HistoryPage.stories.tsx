import type { Meta, StoryObj } from '@storybook/react-vite';
import { HistoryPage } from '#src/pages/HistoryPage/HistoryPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { BUSY_HISTORY } from '#stories/support/sample-busy-history.ts';
import { HISTORY } from '#stories/support/sample-history.ts';

const meta = { component: HistoryPage, parameters: onPage({ at: '/history' }) } satisfies Meta<typeof HistoryPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const BusyDay: Story = { parameters: onPage({ at: '/history?run=busy', replies: { 'GET /api/history': BUSY_HISTORY } }) };

export const AutoBudgetOnly: Story = {
  parameters: onPage({
    at: '/history?show=auto',
    replies: { 'GET /api/history': { ...HISTORY, entries: HISTORY.entries.filter(({ kind }) => kind === 'auto') } },
  }),
};

export const Empty: Story = { parameters: onPage({ replies: { 'GET /api/history': { entries: [], next: null } } }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/history': DOWN } }) };
