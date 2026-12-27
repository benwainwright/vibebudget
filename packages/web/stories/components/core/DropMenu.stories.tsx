import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'antd';
import { DropMenu } from '#src/components/core/DropMenu.tsx';

const meta = {
  component: DropMenu,
  args: {
    menu: {
      items: [
        { key: 'edit', label: 'Edit' },
        { key: 'delete', label: 'Delete' },
      ],
    },
    children: <Button>Open the menu</Button>,
  },
} satisfies Meta<typeof DropMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
