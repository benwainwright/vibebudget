import type { Meta, StoryObj } from '@storybook/react-vite';
import { Announcer } from '#src/components/core/Announcer/Announcer.tsx';

const meta = {
  component: Announcer,
  args: {},
  render: () => (
    <>
      Screen readers say what’s put here, and it can’t be seen. <Announcer />
    </>
  ),
} satisfies Meta<typeof Announcer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
