import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { PendingRow } from '#src/components/features/transactions/PendingRow/PendingRow.tsx';
import { SampleRows } from '#stories/support/SampleRows.tsx';
import { PENDING } from '#stories/support/sample-money.ts';

const SampleRow = (properties: Readonly<Omit<ComponentProps<typeof PendingRow>, 'context'>>) => (
  <SampleRows>{(context) => <PendingRow {...properties} context={context} />}</SampleRows>
);

const meta = {
  component: SampleRow,
  args: { payment: PENDING, balance: 184_250 },
} satisfies Meta<typeof SampleRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
