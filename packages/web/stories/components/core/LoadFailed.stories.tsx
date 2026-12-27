import type { Meta, StoryObj } from '@storybook/react-vite';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';

const meta = {
  component: LoadFailed,
  args: { what: 'your payees' },
} satisfies Meta<typeof LoadFailed>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
