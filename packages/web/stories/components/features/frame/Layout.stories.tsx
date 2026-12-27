import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Layout } from '#src/components/features/frame/Layout/Layout.tsx';

const meta = {
  component: Layout,
  args: { onSignOut: fn() },
  parameters: { layout: 'fullscreen', docs: { story: { inline: false, height: '600px' } } },
} satisfies Meta<typeof Layout>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
