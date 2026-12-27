import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { TransactionDialog } from '#src/components/domain/transactions/TransactionDialog/TransactionDialog.tsx';
import { Opened } from '#stories/support/Opened.tsx';
import { ACCOUNTS, CATEGORIES, SHOPPING } from '#stories/support/sample-money.ts';

const meta = {
  component: TransactionDialog,
  args: {
    dialog: { kind: 'edit', transaction: SHOPPING },
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    onSplit: fn(),
    onDialog: fn(),
    onClose: fn(),
  },
  render: ({ dialog, ...rest }) => (
    <Opened by="Open it">
      {(isOpen, close) => (
        <TransactionDialog {...rest} dialog={isOpen ? dialog : null} onClose={close} />
      )}
    </Opened>
  ),
} satisfies Meta<typeof TransactionDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Edit: Story = {};

export const Split: Story = { args: { dialog: { kind: 'split', transaction: SHOPPING } } };

export const AddRule: Story = { args: { dialog: { kind: 'rule', transaction: SHOPPING } } };

export const AddSchedule: Story = { args: { dialog: { kind: 'schedule', transaction: SHOPPING } } };

export const WhyThisCategory: Story = { args: { dialog: { kind: 'why', transaction: SHOPPING } } };

export const Delete: Story = { args: { dialog: { kind: 'delete', transaction: SHOPPING } } };
