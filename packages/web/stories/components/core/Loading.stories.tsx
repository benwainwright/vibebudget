import type { Meta, StoryObj } from '@storybook/react-vite';
import { Loading } from '#src/components/core/Loading.tsx';

const meta = {
  component: Loading,
} satisfies Meta<typeof Loading>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Taller: Story = { args: { rows: 8 } };
