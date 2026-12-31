import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MoreRows } from '#src/components/core/MoreRows/MoreRows.tsx';

const meta = {
  component: MoreRows,
  args: { more: true, onMore: fn() },
} satisfies Meta<typeof MoreRows>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Loading: Story = { args: { loading: true } };

export const Failed: Story = { args: { hasFailed: true } };
