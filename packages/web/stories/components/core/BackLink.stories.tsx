import type { Meta, StoryObj } from '@storybook/react-vite';
import { BackLink } from '#src/components/core/BackLink.tsx';

const meta = {
  component: BackLink,
  args: { to: '/settings', children: 'Settings' },
} satisfies Meta<typeof BackLink>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
