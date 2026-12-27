import type { Meta, StoryObj } from '@storybook/react-vite';
import { Working } from '#src/components/core/Working.tsx';

const meta = {
  component: Working,
  args: { children: 'Working out your forecast…' },
} satisfies Meta<typeof Working>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
