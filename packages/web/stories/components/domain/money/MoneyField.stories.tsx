import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: MoneyField,
  args: { label: 'Amount', value: '', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <MoneyField {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof MoneyField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filled: Story = { args: { value: '45.99' } };

export const WithProblem: Story = { args: { error: 'Enter an amount' } };
