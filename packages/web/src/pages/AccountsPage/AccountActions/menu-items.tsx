import { DeleteOutlined, DisconnectOutlined, EditOutlined, EyeInvisibleOutlined, EyeOutlined, FileSearchOutlined } from '@ant-design/icons';
import type { Account } from '@budget/core';
import type { MenuProps } from 'antd';

type MenuItems = NonNullable<MenuProps['items']>;

const hidingItem = (isHidden: boolean) => ({
  key: 'hide',
  icon: isHidden ? <EyeOutlined aria-hidden /> : <EyeInvisibleOutlined aria-hidden />,
  label: isHidden ? 'Show in sidebar' : 'Hide from sidebar',
});

export const menuItems = ({ bank, hidden }: Account): MenuItems => [
  { key: 'edit', icon: <EditOutlined aria-hidden />, label: 'Edit account' },
  ...(bank ? [{ key: 'statement', icon: <FileSearchOutlined aria-hidden />, label: 'Fill gaps from a Monzo export' }] : []),
  hidingItem(hidden),
  ...(bank ? [{ key: 'unlink', icon: <DisconnectOutlined aria-hidden />, label: 'Unlink from Monzo' }] : []),
  { key: 'delete', icon: <DeleteOutlined aria-hidden />, danger: true, label: 'Delete account' },
];
