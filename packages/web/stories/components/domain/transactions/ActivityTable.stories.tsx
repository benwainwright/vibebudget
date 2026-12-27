import type { Meta, StoryObj } from '@storybook/react-vite';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { ActivityRow } from '#src/components/domain/transactions/ActivityRow.tsx';
import { ActivityTable } from '#src/components/domain/transactions/ActivityTable.tsx';

const meta = {
  component: ActivityTable,
  args: {
    label: 'Groceries, December 2026',
    total: -3250,
    search: '/transactions',
    children: (
      <ActivityRow date="2026-12-03" payee="Corner Shop" account="Current account">
        <Amount value={-3250} />
      </ActivityRow>
    ),
  },
} satisfies Meta<typeof ActivityTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
