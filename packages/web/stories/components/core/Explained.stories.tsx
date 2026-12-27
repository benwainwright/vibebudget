import type { Meta, StoryObj } from '@storybook/react-vite';
import { Explained } from '#src/components/core/Explained/Explained.tsx';

const meta = {
  component: Explained,
  args: {
    label: 'Not linked',
    text: 'Link Monzo again to carry on syncing from here.',
    children: 'Not linked · synced to 12 Jan',
  },
} satisfies Meta<typeof Explained>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
