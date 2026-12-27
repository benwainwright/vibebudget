import type { Meta, StoryObj } from '@storybook/react-vite';
import { SettingsPage } from '#src/pages/settings/SettingsPage/SettingsPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { ME } from '#stories/support/sample-replies.ts';

const meta = { component: SettingsPage, parameters: onPage({ at: '/settings' }) } satisfies Meta<
  typeof SettingsPage
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const AsAdmin: Story = {
  parameters: onPage({ replies: { 'GET /api/me': { ...ME, isAdmin: true } } }),
};
