import type { Meta, StoryObj } from '@storybook/react-vite';
import { UnknownSwitch } from '#src/components/UnknownSwitch.tsx';

const meta = {
  component: UnknownSwitch,
} satisfies Meta<typeof UnknownSwitch>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
