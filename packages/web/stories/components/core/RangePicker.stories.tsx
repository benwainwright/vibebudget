import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { RangePicker } from '#src/components/core/RangePicker/RangePicker.tsx';

const meta = {
  component: RangePicker<string>,
  args: {
    range: { from: '2027-01-01', to: '2027-01-31', preset: 'this-month' },
    presets: [
      { value: 'this-month', label: 'This month' },
      { value: 'last-month', label: 'Last month' },
    ],
    onChange: fn(),
  },
} satisfies Meta<typeof RangePicker<string>>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Preset: Story = {};

export const OwnDates: Story = {
  args: { range: { from: '2027-01-04', to: '2027-01-19', preset: null } },
};

export const NothingLater: Story = { args: { last: '2027-01-31' } };
