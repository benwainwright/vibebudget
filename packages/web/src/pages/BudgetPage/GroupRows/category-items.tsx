import { AimOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';

interface CategoryItems {
  readonly edit: () => void;
  readonly remove: () => void;
  readonly deleteTarget: (() => void) | undefined;
}

export const categoryItems = ({ edit, remove, deleteTarget }: CategoryItems): RowMenuItem[] => [
  { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit', onClick: edit },
  ...(deleteTarget
    ? [
        {
          key: 'target',
          icon: <AimOutlined aria-hidden />,
          label: 'Delete target',
          danger: true,
          onClick: deleteTarget,
        },
      ]
    : []),
  {
    key: 'delete',
    icon: <DeleteOutlined aria-hidden />,
    label: 'Delete category',
    danger: true,
    onClick: remove,
  },
];
