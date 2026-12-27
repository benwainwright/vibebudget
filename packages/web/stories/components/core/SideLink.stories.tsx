import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SideLink } from '#src/components/core/SideLink/SideLink.tsx';
import { OnSidebar } from '#stories/support/OnSidebar.tsx';

const meta = {
  component: SideLink,
  args: {
    to: '/transactions',
    active: false,
    label: 'Current account',
    right: '£1,842.50',
    onClick: fn(),
  },
  decorators: [
    (Story) => (
      <OnSidebar>
        <Story />
      </OnSidebar>
    ),
  ],
} satisfies Meta<typeof SideLink>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Active: Story = { args: { active: true } };
