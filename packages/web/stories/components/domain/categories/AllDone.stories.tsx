import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { AllDone } from '#src/components/domain/categories/AllDone/AllDone.tsx';

const meta = {
  component: AllDone,
  args: { children: 'Every transaction has a category.', onClose: fn() },
} satisfies Meta<typeof AllDone>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
