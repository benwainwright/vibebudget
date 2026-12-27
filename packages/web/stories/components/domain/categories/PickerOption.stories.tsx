import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { PickerOption } from '#src/components/domain/categories/PickerOption.tsx';

const meta = {
  component: PickerOption,
  args: {
    action: 'Cover from',
    name: 'Food',
    warn: false,
    available: 12_000,
    needs: 0,
    onChoose: fn(),
  },
} satisfies Meta<typeof PickerOption>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const AtRisk: Story = { args: { warn: true, note: 'Rent is due on 1 January' } };

export const Disabled: Story = { args: { disabled: true } };
