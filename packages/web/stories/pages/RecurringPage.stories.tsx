import type { Meta, StoryObj } from '@storybook/react-vite';
import { RecurringPage } from '#src/pages/RecurringPage/RecurringPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';

const meta = {
  component: RecurringPage,
  parameters: onPage({ at: '/settings/scheduled' }),
} satisfies Meta<typeof RecurringPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Empty: Story = { parameters: onPage({ replies: { 'GET /api/recurring': [] } }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/recurring': DOWN } }) };
