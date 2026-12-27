import type { Meta, StoryObj } from '@storybook/react-vite';
import { Link } from 'react-router';
import { HiddenLinks } from '#src/components/core/HiddenLinks/HiddenLinks.tsx';
import { OnSidebar } from '#stories/support/OnSidebar.tsx';

const meta = {
  component: HiddenLinks,
  args: { what: 'accounts', count: 1, children: <Link to="/transactions">Old account</Link> },
  decorators: [
    (Story) => (
      <OnSidebar>
        <Story />
      </OnSidebar>
    ),
  ],
} satisfies Meta<typeof HiddenLinks>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
