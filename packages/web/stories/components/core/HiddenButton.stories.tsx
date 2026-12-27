import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { HiddenButton } from '#src/components/core/HiddenButton.tsx';

const meta = {
  component: HiddenButton,
  args: { what: 'categories', count: 3, onClick: fn() },
} satisfies Meta<typeof HiddenButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
