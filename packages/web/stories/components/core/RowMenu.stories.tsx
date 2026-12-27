import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DeleteOutlined, EditOutlined } from '@ant-design/icons';
import { RowContextMenu } from '#src/components/core/RowMenu/RowContextMenu.tsx';

const meta = {
  component: RowContextMenu,
  args: {
    items: [
      { key: 'edit', icon: <EditOutlined />, label: 'Edit', onClick: fn() },
      { key: 'delete', icon: <DeleteOutlined />, label: 'Delete', danger: true, onClick: fn() },
    ],
  },
  render: ({ items }) => (
    <div role="list">
      <div role="listitem">
        Right-click this row with a mouse
        <RowContextMenu items={items} />
      </div>
    </div>
  ),
} satisfies Meta<typeof RowContextMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
