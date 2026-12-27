import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Button } from 'antd';
import { SelectionBar } from '#src/components/core/SelectionBar/SelectionBar.tsx';

const meta = {
  component: SelectionBar,
  args: {
    label: 'Chosen transactions',
    count: 3,
    onClear: fn(),
    children: <Button>Delete</Button>,
  },
} satisfies Meta<typeof SelectionBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
