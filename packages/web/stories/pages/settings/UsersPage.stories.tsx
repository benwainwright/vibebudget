import type { Meta, StoryObj } from '@storybook/react-vite';
import { UsersPage } from '#src/pages/settings/UsersPage/UsersPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { ME } from '#stories/support/sample-replies.ts';

const meta = { component: UsersPage, parameters: onPage({ at: '/settings/users' }) } satisfies Meta<
  typeof UsersPage
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {
  parameters: onPage({
    replies: {
      'GET /api/users': [
        { ...ME, isAdmin: true },
        { ...ME, id: 'alex', name: 'Alex' },
      ],
    },
  }),
};

export const OnlyYou: Story = {
  parameters: onPage({ replies: { 'GET /api/users': [{ ...ME, isAdmin: true }] } }),
};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/users': DOWN } }) };
