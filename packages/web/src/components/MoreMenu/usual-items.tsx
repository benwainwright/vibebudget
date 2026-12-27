import { DeleteOutlined, EditOutlined } from '@ant-design/icons';
import type { MoreItem } from './more-item.ts';

export const editItem = (onChoose: () => void): MoreItem => ({
  key: 'edit',
  icon: <EditOutlined aria-hidden />,
  label: 'Edit',
  onChoose,
});

export const deleteItem = (warning: string, onConfirm: () => void): MoreItem => ({
  key: 'delete',
  icon: <DeleteOutlined aria-hidden />,
  label: 'Delete',
  danger: true,
  ask: { warning, onConfirm },
});
