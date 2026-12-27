import type { Meta, StoryObj } from '@storybook/react-vite';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';

const meta = {
  component: Outdated,
  args: { isOutdated: true, children: 'Last month’s figures, while this month’s load' },
} satisfies Meta<typeof Outdated>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Waiting: Story = {};

export const UpToDate: Story = { args: { isOutdated: false, children: 'This month’s figures' } };
