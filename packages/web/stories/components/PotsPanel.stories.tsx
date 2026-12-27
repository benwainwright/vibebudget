import type { Meta, StoryObj } from '@storybook/react-vite';
import { PotsPanel } from '#src/components/PotsPanel/PotsPanel.tsx';

const meta = {
  component: PotsPanel,
} satisfies Meta<typeof PotsPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
