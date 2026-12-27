import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'antd';
import { tip } from '#src/lib/tip.ts';
import { Tips } from '#src/components/core/Tips/Tips.tsx';

const meta = {
  component: Tips,
  render: () => (
    <Button {...tip('Funds scheduled payments, then targets, until the money runs out')}>
      Auto budget
    </Button>
  ),
} satisfies Meta<typeof Tips>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
