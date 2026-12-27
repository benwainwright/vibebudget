import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';

const meta = {
  component: ConnectedButton,
  args: { children: 'Sync now', onClick: fn() },
} satisfies Meta<typeof ConnectedButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Disabled: Story = { args: { disabled: true } };
