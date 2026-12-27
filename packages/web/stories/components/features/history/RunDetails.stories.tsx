import type { Meta, StoryObj } from '@storybook/react-vite';
import { RunDetails } from '#src/components/features/history/RunDetails/RunDetails.tsx';
import { AUTO_BUDGET_RUN } from '#stories/support/sample-runs.ts';

const meta = {
  component: RunDetails,
  args: { run: AUTO_BUDGET_RUN },
} satisfies Meta<typeof RunDetails>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Finished: Story = {};

export const Running: Story = {
  args: { run: { ...AUTO_BUDGET_RUN, status: 'running', finishedAt: null, outcome: null } },
};

export const StoppedEarly: Story = {
  args: {
    run: { ...AUTO_BUDGET_RUN, status: 'failed', error: 'Monzo didn’t answer', outcome: null },
  },
};
