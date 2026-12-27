import type { Meta, StoryObj } from '@storybook/react-vite';
import { WaitingForBank } from '#src/components/features/home/WaitingForBank/WaitingForBank.tsx';

const meta = {
  component: WaitingForBank,
} satisfies Meta<typeof WaitingForBank>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
