import type { Meta, StoryObj } from '@storybook/react-vite';
import { ForecastPage } from '#src/pages/ForecastPage/ForecastPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { WITH_SCENARIO, SCENARIO } from '#stories/support/sample-scenarios.ts';

const meta = { component: ForecastPage, parameters: onPage({ at: '/forecast' }) } satisfies Meta<
  typeof ForecastPage
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Scenario: Story = {
  parameters: onPage({ at: `/forecast?scenario=${SCENARIO.id}`, replies: WITH_SCENARIO }),
};

export const Failed: Story = {
  parameters: onPage({ replies: { 'GET /api/reports/forecast': DOWN } }),
};
