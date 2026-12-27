import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SplitItButton } from '#src/components/domain/transactions/SplitItButton.tsx';

const meta = {
  component: SplitItButton,
  args: { onClick: fn() },
} satisfies Meta<typeof SplitItButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
