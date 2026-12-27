import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { NumberField } from '#src/components/core/NumberField/NumberField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: NumberField,
  args: { label: 'Day of the month', value: 12, onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <NumberField {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof NumberField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const WholeNumber: Story = { args: { precision: 0, min: 1, max: 31 } };

export const Explained: Story = { args: { description: 'Between 1 and 31' } };

export const WithProblem: Story = { args: { error: 'Enter a number' } };
