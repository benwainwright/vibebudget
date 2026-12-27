import type { Meta, StoryObj } from '@storybook/react-vite';
import { Muted } from '#src/components/core/Muted.tsx';

const meta = {
  component: Muted,
  args: { children: 'Last checked today at 09:30' },
} satisfies Meta<typeof Muted>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Small: Story = { args: { small: true } };
