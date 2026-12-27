import type { Meta, StoryObj } from '@storybook/react-vite';
import { ToTransactions } from '#src/components/domain/transactions/ToTransactions.tsx';

const meta = {
  component: ToTransactions,
} satisfies Meta<typeof ToTransactions>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
