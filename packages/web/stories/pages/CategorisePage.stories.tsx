import type { Meta, StoryObj } from '@storybook/react-vite';
import { CategorisePage } from '#src/pages/CategorisePage/CategorisePage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { DASHBOARD, TO_CATEGORISE } from '#stories/support/sample-budget.ts';

const meta = {
  component: CategorisePage,
  parameters: onPage({ at: '/categorise', path: '/categorise/:key?' }),
} satisfies Meta<typeof CategorisePage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {
  parameters: onPage({
    replies: { 'GET /api/dashboard': { ...DASHBOARD, toCategorise: [TO_CATEGORISE] } },
  }),
};

export const AllDone: Story = {
  parameters: onPage({
    replies: { 'GET /api/dashboard': { ...DASHBOARD, toCategorise: [], recent: [] } },
  }),
};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/dashboard': DOWN } }) };
