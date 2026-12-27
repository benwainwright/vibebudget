import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SplitEditor } from '#src/components/domain/transactions/SplitEditor/SplitEditor.tsx';
import { ACCOUNTS, SHOPPING, SPLIT } from '#stories/support/sample-money.ts';

const meta = {
  component: SplitEditor,
  args: { transaction: SPLIT, transferAccounts: ACCOUNTS, onSave: fn(), onCancel: fn() },
} satisfies Meta<typeof SplitEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const AlreadySplit: Story = {};

export const NotSplitYet: Story = { args: { transaction: SHOPPING } };
