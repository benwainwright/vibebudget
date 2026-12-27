import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CategoryField } from '#src/components/domain/categories/CategoryField/CategoryField.tsx';

const meta = {
  component: CategoryField,
  args: { label: 'Category for Corner Shop', name: 'Food', quiet: false, onOpen: fn() },
} satisfies Meta<typeof CategoryField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Chosen: Story = {};

export const Missing: Story = { args: { name: '' } };

export const Quiet: Story = { args: { quiet: true } };
