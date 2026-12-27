import type { Meta, StoryObj } from '@storybook/react-vite';
import { ComingUpPage } from '#src/pages/ComingUpPage/ComingUpPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';

const meta = {
  component: ComingUpPage,
  parameters: onPage({ at: '/scheduled/coming-up' }),
} satisfies Meta<typeof ComingUpPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Empty: Story = {
  parameters: onPage({ replies: { 'GET /api/recurring/upcoming': [] } }),
};

export const Failed: Story = {
  parameters: onPage({ replies: { 'GET /api/recurring/upcoming': DOWN } }),
};
