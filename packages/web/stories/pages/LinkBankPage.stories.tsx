import type { Meta, StoryObj } from '@storybook/react-vite';
import { LinkBankPage } from '#src/pages/LinkBankPage/LinkBankPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { ME } from '#stories/support/sample-replies.ts';

const meta = {
  component: LinkBankPage,
  parameters: onPage({ at: '/settings/accounts/link' }),
} satisfies Meta<typeof LinkBankPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const NeedsAMonzoClient: Story = {
  parameters: onPage({ replies: { 'GET /api/me': { ...ME, ownMonzoClient: false } } }),
};

export const NotSetUpOnTheServer: Story = {
  parameters: onPage({ replies: { 'GET /api/bank/status': { enabled: false } } }),
};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/bank/status': DOWN } }) };
