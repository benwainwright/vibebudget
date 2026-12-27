import type { Meta, StoryObj } from '@storybook/react-vite';
import { Failed } from '#src/components/core/Failed.tsx';

const meta = {
  component: Failed,
  args: { title: 'This couldn’t be shown' },
} satisfies Meta<typeof Failed>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
