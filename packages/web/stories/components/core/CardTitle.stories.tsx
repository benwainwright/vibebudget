import type { Meta, StoryObj } from '@storybook/react-vite';
import { CardTitle } from '#src/components/core/CardTitle.tsx';

const meta = {
  component: CardTitle,
  args: { children: 'Coming up' },
} satisfies Meta<typeof CardTitle>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const WithNote: Story = { args: { note: 'The next seven payments' } };
