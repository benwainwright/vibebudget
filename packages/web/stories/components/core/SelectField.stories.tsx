import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SelectField } from '#src/components/core/SelectField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: SelectField<string>,
  args: {
    label: 'How often',
    value: null,
    options: [
      { value: 'weekly', label: 'Every week' },
      { value: 'monthly', label: 'Every month' },
      { value: 'yearly', label: 'Every year' },
    ],
    onChange: fn(),
  },
  render: ({ value, onChange, ...rest }) => (
    <Remembered<string | null>
      start={value}
      onChange={(next) => {
        if (next !== null) {
          onChange(next);
        }
      }}
    >
      {(chosen, choose) => <SelectField {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof SelectField<string>>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Chosen: Story = { args: { value: 'monthly' } };

export const NothingChosen: Story = { args: { placeholder: 'Choose how often' } };

export const WithProblem: Story = { args: { error: 'Choose how often' } };

export const Disabled: Story = { args: { value: 'weekly', disabled: true } };
