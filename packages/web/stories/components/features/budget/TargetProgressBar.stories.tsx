import type { Meta, StoryObj } from '@storybook/react-vite';
import { buildRuleOf } from '@budget/core';
import { TargetProgressBar } from '#src/components/features/budget/TargetProgressBar/TargetProgressBar.tsx';

const meta = {
  component: TargetProgressBar,
  args: {
    name: 'Holidays',
    rule: buildRuleOf({ kind: 'custom', amount: 60_000, dueDate: '2027-06-01' }),
    progress: { saved: 30_000, total: 60_000, steps: 6, step: 3, due: 30_000 },
  },
} satisfies Meta<typeof TargetProgressBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const OnTrack: Story = {};

export const Behind: Story = { args: { progress: { saved: 10_000, total: 60_000, steps: 6, step: 3, due: 30_000 } } };

export const Done: Story = { args: { progress: { saved: 60_000, total: 60_000, steps: 6, step: 3, due: 30_000 } } };
