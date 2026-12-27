import type { Meta, StoryObj } from '@storybook/react-vite';
import { PotsPage } from '#src/pages/settings/PotsPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { POT_STATUS } from '#stories/support/sample-replies.ts';

const meta = { component: PotsPage, parameters: onPage({ at: '/settings/pots' }) } satisfies Meta<
  typeof PotsPage
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const MovingMoney: Story = {};

export const PreviewOnly: Story = {
  parameters: onPage({
    replies: {
      'GET /api/pots': { ...POT_STATUS, settings: { ...POT_STATUS.settings, enabled: false } },
    },
  }),
};

export const NoPots: Story = {
  parameters: onPage({ replies: { 'GET /api/pots': { ...POT_STATUS, pots: [], plan: null } } }),
};

export const MonzoIsHavingTrouble: Story = {
  parameters: onPage({
    replies: {
      'GET /api/pots': { ...POT_STATUS, pots: [], plan: null, error: 'Monzo isn’t answering.' },
    },
  }),
};

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/pots': DOWN } }) };
