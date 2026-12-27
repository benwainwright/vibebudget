import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { TextField } from '#src/components/core/TextField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: TextField,
  args: { label: 'Name', value: '', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <TextField {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof TextField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { placeholder: 'Such as Rent' } };

export const Filled: Story = { args: { value: 'Rent' } };

export const Explained: Story = {
  args: { description: 'Shown on the Budget page', optional: true },
};

export const WithProblem: Story = { args: { error: 'Enter a name' } };

export const Disabled: Story = { args: { value: 'Rent', disabled: true } };
