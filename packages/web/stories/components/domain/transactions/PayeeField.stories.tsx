import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { PayeeField } from '#src/components/domain/transactions/PayeeField/PayeeField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: PayeeField,
  args: { label: 'Payee', value: 'Corner Shop', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(typed, type) => <PayeeField {...rest} value={typed} onChange={type} />}
    </Remembered>
  ),
} satisfies Meta<typeof PayeeField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const WithProblem: Story = { args: { value: '', error: 'Enter a payee' } };
