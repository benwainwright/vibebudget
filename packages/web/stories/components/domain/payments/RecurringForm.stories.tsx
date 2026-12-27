import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { RecurringForm } from '#src/components/domain/payments/RecurringForm/RecurringForm.tsx';
import { RENT } from '#stories/support/sample-money.ts';

const meta = {
  component: RecurringForm,
  args: { series: null, onDone: fn() },
} satisfies Meta<typeof RecurringForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Add: Story = {};

export const Edit: Story = { args: { series: RENT, onDelete: fn() } };
