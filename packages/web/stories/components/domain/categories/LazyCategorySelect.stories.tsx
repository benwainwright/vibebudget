import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { LazyCategorySelect } from '#src/components/domain/categories/LazyCategorySelect/LazyCategorySelect.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';
import { ACCOUNTS, CATEGORIES } from '#stories/support/sample-money.ts';

const meta = {
  component: LazyCategorySelect,
  args: {
    label: 'Category for Corner Shop',
    value: 'food',
    categories: CATEGORIES,
    accounts: ACCOUNTS,
    onChange: fn(),
  },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <LazyCategorySelect {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof LazyCategorySelect>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Chosen: Story = {};

export const NothingChosen: Story = { args: { value: null } };

export const Transfer: Story = { args: { value: 'transfer:savings', transferAccounts: ACCOUNTS } };
