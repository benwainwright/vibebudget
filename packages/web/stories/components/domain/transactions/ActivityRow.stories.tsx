import type { Meta, StoryObj } from '@storybook/react-vite';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { ActivityRow } from '#src/components/domain/transactions/ActivityRow.tsx';

const meta = {
  component: ActivityRow,
  args: {
    date: '2027-01-12',
    payee: 'Corner Shop',
    account: 'Current account',
    children: <Amount value={-1250} />,
  },
  render: (row) => (
    <table style={{ width: '100%' }}>
      <tbody>
        <ActivityRow {...row} />
      </tbody>
    </table>
  ),
} satisfies Meta<typeof ActivityRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Split: Story = { args: { isSplit: true, memo: 'Weekly shop' } };
