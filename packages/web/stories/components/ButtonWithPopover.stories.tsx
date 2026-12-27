import type { Meta, StoryObj } from '@storybook/react-vite';
import { ButtonWithPopover } from '#src/components/ButtonWithPopover/ButtonWithPopover.tsx';

const meta = {
  component: ButtonWithPopover,
  args: { children: 'Why this amount?', opens: { content: 'What’s left after every payment this month.', placement: 'bottomLeft' } },
} satisfies Meta<typeof ButtonWithPopover>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
