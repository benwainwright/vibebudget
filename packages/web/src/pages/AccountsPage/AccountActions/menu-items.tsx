import {
  DeleteOutlined,
  DisconnectOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FileSearchOutlined,
} from '@ant-design/icons';
import type { Account } from '@budget/core';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';

type MenuItem = Omit<RowMenuItem, 'onClick'>;

const hidingItem = (isHidden: boolean): MenuItem => ({
  key: 'hide',
  icon: isHidden ? <EyeOutlined aria-hidden /> : <EyeInvisibleOutlined aria-hidden />,
  label: isHidden ? 'Show in sidebar' : 'Hide from sidebar',
});

export const menuItems = ({ bank, hidden }: Account): MenuItem[] => [
  { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit' },
  ...(bank
    ? [
        {
          key: 'statement',
          icon: <FileSearchOutlined aria-hidden />,
          label: 'Fill gaps from a Monzo export',
        },
      ]
    : []),
  hidingItem(hidden),
  ...(bank
    ? [{ key: 'unlink', icon: <DisconnectOutlined aria-hidden />, label: 'Unlink from Monzo' }]
    : []),
  { key: 'delete', icon: <DeleteOutlined aria-hidden />, danger: true, label: 'Delete' },
];
