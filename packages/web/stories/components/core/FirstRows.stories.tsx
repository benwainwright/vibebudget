import type { Meta, StoryObj } from '@storybook/react-vite';
import { DrawnAfter } from '#src/components/core/FirstRows/DrawnAfter.tsx';

const meta = {
  component: DrawnAfter,
  args: {
    children: 'This part is drawn just after the rest of the page, so the page opens sooner.',
  },
} satisfies Meta<typeof DrawnAfter>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
