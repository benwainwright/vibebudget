import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { PotsNav } from '#src/components/features/frame/PotsNav/PotsNav.tsx';
import { OnSidebar } from '#stories/support/OnSidebar.tsx';

const meta = {
  component: PotsNav,
  args: { onNavigate: fn() },
  decorators: [
    (Story) => (
      <OnSidebar>
        <Story />
      </OnSidebar>
    ),
  ],
} satisfies Meta<typeof PotsNav>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
