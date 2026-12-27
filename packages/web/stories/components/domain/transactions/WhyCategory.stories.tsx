import type { Meta, StoryObj } from '@storybook/react-vite';
import { WhyCategory } from '#src/components/domain/transactions/WhyCategory/WhyCategory.tsx';
import { CATEGORIES, SHOPPING, ACCOUNTS } from '#stories/support/sample-money.ts';

const meta = {
  component: WhyCategory,
  args: { transaction: SHOPPING, categories: CATEGORIES, accounts: ACCOUNTS },
} satisfies Meta<typeof WhyCategory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
