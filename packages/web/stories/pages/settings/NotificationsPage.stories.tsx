import type { Meta, StoryObj } from '@storybook/react-vite';
import { NotificationsPage } from '#src/pages/settings/NotificationsPage/NotificationsPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';

const meta = {
  component: NotificationsPage,
  parameters: onPage({ at: '/settings/notifications' }),
} satisfies Meta<typeof NotificationsPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Failed: Story = {
  parameters: onPage({ replies: { 'GET /api/settings/notifications': DOWN } }),
};
