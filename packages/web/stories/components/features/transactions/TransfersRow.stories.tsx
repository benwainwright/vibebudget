import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { fn } from 'storybook/test';
import { TransfersRow } from '#src/components/features/transactions/TransfersRow/TransfersRow.tsx';
import { SampleRows } from '#stories/support/SampleRows.tsx';
import { TRANSFERS, YESTERDAY } from '#stories/support/sample-money.ts';

const SampleRow = (properties: Readonly<Omit<ComponentProps<typeof TransfersRow>, 'context'>>) => (
  <SampleRows>{(context) => <TransfersRow {...properties} context={context} />}</SampleRows>
);

const meta = {
  component: SampleRow,
  args: { date: YESTERDAY, transfers: TRANSFERS, balance: 184_250, open: false, onToggle: fn() },
} satisfies Meta<typeof SampleRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Together: Story = {};

export const Apart: Story = { args: { open: true } };
