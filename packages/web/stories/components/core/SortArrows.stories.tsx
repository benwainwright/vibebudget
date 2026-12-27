import type { Meta, StoryObj } from '@storybook/react-vite';
import { SortArrows } from '#src/components/core/SortArrows.tsx';

const meta = {
  component: SortArrows,
  args: { direction: 'up' },
} satisfies Meta<typeof SortArrows>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Up: Story = {};

export const Down: Story = { args: { direction: 'down' } };

export const Unsorted: Story = { args: { direction: null } };
