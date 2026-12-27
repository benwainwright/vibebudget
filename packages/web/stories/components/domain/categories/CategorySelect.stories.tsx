import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';
import { ACCOUNTS } from '#stories/support/sample-money.ts';

const meta = {
  component: CategorySelect,
  args: { label: 'Category', value: 'food', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <CategorySelect {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof CategorySelect>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Chosen: Story = {};

export const NothingChosen: Story = { args: { value: null, optional: true } };

export const WithTransfers: Story = { args: { transferAccounts: ACCOUNTS, onSplit: fn() } };

export const WithProblem: Story = { args: { value: null, error: 'Choose a category' } };
