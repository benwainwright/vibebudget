import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CategorySheet } from '#src/components/domain/categories/CategorySheet/CategorySheet.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';
import { ACCOUNTS } from '#stories/support/sample-money.ts';

const meta = {
  component: CategorySheet,
  args: { value: 'food', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <CategorySheet {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof CategorySheet>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const WithTransfers: Story = { args: { transferAccounts: ACCOUNTS, onSplit: fn() } };
