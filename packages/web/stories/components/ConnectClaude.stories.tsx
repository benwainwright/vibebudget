import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConnectClaude } from '#src/components/ConnectClaude.tsx';

const meta = {
  component: ConnectClaude,
} satisfies Meta<typeof ConnectClaude>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
