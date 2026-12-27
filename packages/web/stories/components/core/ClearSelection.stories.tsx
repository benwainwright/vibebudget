import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ClearSelection } from '#src/components/core/ClearSelection.tsx';

const meta = {
  component: ClearSelection,
  args: { onClear: fn() },
} satisfies Meta<typeof ClearSelection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
