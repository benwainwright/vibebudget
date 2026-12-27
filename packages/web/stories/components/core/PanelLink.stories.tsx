import type { Meta, StoryObj } from '@storybook/react-vite';
import { PanelLink } from '#src/components/core/PanelLink.tsx';

const meta = {
  component: PanelLink,
  args: { to: '/panel', children: 'Edit Food' },
} satisfies Meta<typeof PanelLink>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
