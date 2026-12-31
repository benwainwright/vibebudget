import type { Meta, StoryObj } from '@storybook/react-vite';
import { RegularReport } from '#src/components/features/reports/RegularReport/RegularReport.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { REGULAR } from '#stories/support/sample-reports.ts';

const meta = {
  component: RegularReport,
} satisfies Meta<typeof RegularReport>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = { parameters: onPage({ replies: { 'GET /api/recurring': REGULAR } }) };

export const Empty: Story = { parameters: onPage({ replies: { 'GET /api/recurring': [] } }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/recurring': DOWN } }) };
