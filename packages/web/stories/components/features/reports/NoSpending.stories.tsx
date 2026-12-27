import type { Meta, StoryObj } from '@storybook/react-vite';
import { NoSpending } from '#src/components/features/reports/NoSpending.tsx';

const meta = {
  component: NoSpending,
} satisfies Meta<typeof NoSpending>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
