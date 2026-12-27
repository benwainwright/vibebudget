import type { Meta, StoryObj } from '@storybook/react-vite';
import { ButtonWithPopover } from '#src/components/core/ButtonWithPopover/ButtonWithPopover.tsx';

const meta = {
  component: ButtonWithPopover,
  args: {
    children: 'Why this amount?',
    opens: { label: 'Why this amount?', content: 'What’s left after every payment this month.' },
  },
} satisfies Meta<typeof ButtonWithPopover>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
