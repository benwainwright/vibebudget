import type { Meta, StoryObj } from '@storybook/react-vite';
import { PanelStatus } from '#src/components/domain/categories/PanelStatus.tsx';

const meta = {
  component: PanelStatus,
  args: { error: null },
} satisfies Meta<typeof PanelStatus>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Loading: Story = {};

export const Missing: Story = { args: { missing: true } };

export const Failed: Story = { args: { error: new Error('No answer') } };
