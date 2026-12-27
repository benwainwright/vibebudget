import type { Meta, StoryObj } from '@storybook/react-vite';
import { RecentTransactions } from '#src/components/features/home/RecentTransactions/RecentTransactions.tsx';

const meta = {
  component: RecentTransactions,
} satisfies Meta<typeof RecentTransactions>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
