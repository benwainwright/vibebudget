import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: SwitchField,
  args: {
    label: 'Tell me about new payments',
    description: 'On this device only',
    checked: false,
    onChange: fn(),
  },
  render: ({ checked, onChange, ...rest }) => (
    <Remembered<boolean | undefined>
      start={checked}
      onChange={(next) => {
        onChange(next === true);
      }}
    >
      {(chosen, choose) => <SwitchField {...rest} checked={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof SwitchField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Off: Story = {};

export const On: Story = { args: { checked: true } };

export const NotLoadedYet: Story = { args: { checked: undefined } };

export const Disabled: Story = { args: { disabled: true } };
