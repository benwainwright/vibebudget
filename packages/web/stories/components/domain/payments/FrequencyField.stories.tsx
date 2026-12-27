import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FrequencyField } from '#src/components/domain/payments/FrequencyField/FrequencyField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: FrequencyField,
  args: { value: 'monthly', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <FrequencyField {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof FrequencyField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Monthly: Story = {};

export const Custom: Story = { args: { value: 'every 3 weeks' } };

export const CanBeOnce: Story = { args: { value: 'once', once: true } };
