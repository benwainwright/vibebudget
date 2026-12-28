import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DateField } from '#src/components/core/DateField/DateField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: DateField,
  args: { label: 'Date', value: '2027-01-15', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <DateField {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof DateField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Chosen: Story = {};

export const CanBeCleared: Story = { args: { canClear: true, optional: true } };

export const Disabled: Story = { args: { disabled: true } };

export const WithProblem: Story = { args: { value: '', error: 'Choose a date' } };
