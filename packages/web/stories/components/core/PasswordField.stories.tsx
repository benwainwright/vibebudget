import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { PasswordField } from '#src/components/core/PasswordField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: PasswordField,
  args: { label: 'Password', value: '', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <PasswordField {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof PasswordField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Current: Story = {};

export const New: Story = { args: { label: 'New password', isNew: true } };

export const WithProblem: Story = { args: { error: 'Enter your password' } };
