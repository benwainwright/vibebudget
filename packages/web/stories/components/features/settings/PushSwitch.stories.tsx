import type { Meta, StoryObj } from '@storybook/react-vite';
import { PushSwitch } from '#src/components/features/settings/PushSwitch/PushSwitch.tsx';

const meta = {
  component: PushSwitch,
} satisfies Meta<typeof PushSwitch>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
