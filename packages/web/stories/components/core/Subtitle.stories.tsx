import type { Meta, StoryObj } from '@storybook/react-vite';
import { Subtitle } from '#src/components/core/Subtitle.tsx';

const meta = { component: Subtitle, args: { children: 'Minimum balances' } } satisfies Meta<
  typeof Subtitle
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
