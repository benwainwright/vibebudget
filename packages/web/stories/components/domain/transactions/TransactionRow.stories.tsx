import type { Meta, StoryObj } from '@storybook/react-vite';
import { requirePresent } from '@budget/core';
import type { ComponentProps } from 'react';
import { TransactionRow } from '#src/components/domain/transactions/TransactionRow/TransactionRow.tsx';
import { SampleRows } from '#stories/support/SampleRows.tsx';
import { PENDING, SHOPPING, SPLIT, TRANSFERS } from '#stories/support/sample-money.ts';

const SampleRow = (properties: Readonly<Omit<ComponentProps<typeof TransactionRow>, 'context'>>) => (
  <SampleRows>{(context) => <TransactionRow {...properties} context={context} />}</SampleRows>
);

const meta = {
  component: SampleRow,
  args: { transaction: SHOPPING },
} satisfies Meta<typeof SampleRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Split: Story = { args: { transaction: SPLIT } };

export const NoCategory: Story = { args: { transaction: { ...SHOPPING, categoryId: null, note: '', tags: [] } } };

export const Pending: Story = { args: { transaction: PENDING } };

export const Transfer: Story = { args: { transaction: requirePresent(TRANSFERS[0]) } };

export const PayeeTagged: Story = { args: { transaction: { ...SHOPPING, payee: 'Landlord' } } };

export const Scheduled: Story = { args: { transaction: { ...SHOPPING, payee: 'Landlord', categoryId: 'rent', recurringId: 'rent' } } };
