import type { Meta, StoryObj } from '@storybook/react-vite';
import { ScrollMark } from '#src/components/core/ScrollMark/ScrollMark.tsx';

const meta = {
  component: ScrollMark,
  render: () => (
    <div style={{ height: '300vh' }}>
      Scroll down to see the mark on the right.
      <ScrollMark />
    </div>
  ),
} satisfies Meta<typeof ScrollMark>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
