import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { EditTransactionForm } from '#src/components/domain/transactions/EditTransactionForm/EditTransactionForm.tsx';
import { ACCOUNTS, CATEGORIES, SHOPPING, SPLIT, TYPED_IN } from '#stories/support/sample-money.ts';

const meta = {
  component: EditTransactionForm,
  args: { transaction: SHOPPING, accounts: ACCOUNTS, categories: CATEGORIES, onSplit: fn(), onDelete: fn(), onDone: fn() },
} satisfies Meta<typeof EditTransactionForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const FromTheBank: Story = {};

const LINKED = ACCOUNTS.map((account) =>
  account.id === SHOPPING.accountId
    ? { ...account, bank: { status: 'linked' as const, lastSyncedAt: null, accessExpiresAt: null } }
    : account,
);

export const LinkedToTheBank: Story = { args: { accounts: LINKED } };

export const TypedIn: Story = { args: { transaction: TYPED_IN } };

export const Split: Story = { args: { transaction: SPLIT } };
