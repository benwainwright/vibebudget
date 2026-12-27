import type { Meta, StoryObj } from '@storybook/react-vite';
import { AccessPage } from '#src/pages/settings/AccessPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';

const meta = {
  component: AccessPage,
  parameters: onPage({ at: '/settings/access' }),
} satisfies Meta<typeof AccessPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const NoTokensYet: Story = {
  parameters: onPage({ replies: { 'GET /api/access-tokens': [] } }),
};

export const Failed: Story = {
  parameters: onPage({ replies: { 'GET /api/access-tokens': DOWN } }),
};
