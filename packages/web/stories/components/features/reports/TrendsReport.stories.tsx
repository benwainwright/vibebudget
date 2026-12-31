import type { Meta, StoryObj } from '@storybook/react-vite';
import { TrendsReport } from '#src/components/features/reports/TrendsReport/TrendsReport.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { REPORT_MONTHS } from '#stories/support/sample-reports.ts';

const NOTHING = {
  'GET /api/reports/spending': { months: REPORT_MONTHS, rows: [], income: [] },
  'GET /api/reports/balances': { months: REPORT_MONTHS, accounts: [] },
};

const meta = {
  component: TrendsReport,
} satisfies Meta<typeof TrendsReport>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Empty: Story = { parameters: onPage({ replies: NOTHING }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/reports/balances': DOWN } }) };
