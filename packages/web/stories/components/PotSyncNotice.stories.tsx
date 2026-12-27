import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { PotSyncNotice } from '#src/components/PotSyncNotice.tsx';

const meta = {
  component: PotSyncNotice,
  args: { moves: 'Moving £25.00 to Holidays in 15 seconds.', onMove: fn(), onCancel: fn() },
} satisfies Meta<typeof PotSyncNotice>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
