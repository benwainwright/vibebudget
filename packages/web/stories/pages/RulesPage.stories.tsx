import type { Meta, StoryObj } from '@storybook/react-vite';
import { RulesPage } from '#src/pages/RulesPage/RulesPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';

const meta = { component: RulesPage, parameters: onPage({ at: '/settings/rules' }) } satisfies Meta<
  typeof RulesPage
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Empty: Story = { parameters: onPage({ replies: { 'GET /api/rules': [] } }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/rules': DOWN } }) };
