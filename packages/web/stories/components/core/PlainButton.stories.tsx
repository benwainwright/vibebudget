import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { PlainButton } from '#src/components/core/PlainButton.tsx';

const meta = {
  component: PlainButton,
  args: { children: 'Show details', onClick: fn() },
} satisfies Meta<typeof PlainButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Disabled: Story = { args: { disabled: true } };
