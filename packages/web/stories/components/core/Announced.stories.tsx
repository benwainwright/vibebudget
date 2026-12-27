import type { Meta, StoryObj } from '@storybook/react-vite';
import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { Announcer } from '#src/components/core/Announcer/Announcer.tsx';

const meta = {
  component: Announced,
  args: { text: 'Showing 3 categories', atOnce: true },
  render: (said) => (
    <>
      Nothing shows here, but a screen reader says “{said.text}”. <Announced {...said} />
      <Announcer />
    </>
  ),
} satisfies Meta<typeof Announced>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
