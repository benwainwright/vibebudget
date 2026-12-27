import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Remembered } from '#stories/support/Remembered.tsx';
import { DirectionField } from '#src/components/domain/transactions/DirectionField.tsx';

const meta = {
  component: DirectionField,
  args: { value: 'outflow', onChange: fn() },
  render: ({ value, onChange: _onChange, ...rest }) => (
    <Remembered start={value}>
      {(direction, setDirection) => <DirectionField {...rest} value={direction} onChange={setDirection} />}
    </Remembered>
  ),
} satisfies Meta<typeof DirectionField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const PaidOut: Story = {};

export const PaidIn: Story = { args: { value: 'inflow' } };

export const Disabled: Story = { args: { disabled: true } };
