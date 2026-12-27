import type { Meta, StoryObj } from '@storybook/react-vite';
import { AccountPage } from '#src/pages/settings/AccountPage/AccountPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { ME } from '#stories/support/sample-replies.ts';

const meta = {
  component: AccountPage,
  parameters: onPage({ at: '/settings/account' }),
} satisfies Meta<typeof AccountPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const NeedsAMonzoClient: Story = {
  parameters: onPage({ replies: { 'GET /api/me': { ...ME, ownMonzoClient: false } } }),
};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/me': DOWN } }) };
