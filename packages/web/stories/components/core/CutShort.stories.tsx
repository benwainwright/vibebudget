import type { Meta, StoryObj } from '@storybook/react-vite';
import { CutShort } from '#src/components/core/CutShort.tsx';

const meta = {
  component: CutShort,
  args: {
    text: 'The Very Long Named Corner Shop and Post Office of Little Snoring',
    style: {
      display: 'block',
      width: 160,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  },
} satisfies Meta<typeof CutShort>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
