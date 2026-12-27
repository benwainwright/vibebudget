import type { Meta, StoryObj } from '@storybook/react-vite';
import { BillsShort } from '#src/components/features/budget/BillsShort/BillsShort.tsx';

const meta = {
  component: BillsShort,
  args: { name: 'Bills', short: 2450 },
} satisfies Meta<typeof BillsShort>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
