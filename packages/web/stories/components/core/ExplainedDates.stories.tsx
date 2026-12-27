import type { Meta, StoryObj } from '@storybook/react-vite';
import { ExplainedDates } from '#src/components/core/ExplainedDates/ExplainedDates.tsx';

const meta = {
  component: ExplainedDates,
  args: {
    dates: 'This month',
    children: 'Reports count spending on the day it left your account.',
  },
} satisfies Meta<typeof ExplainedDates>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
