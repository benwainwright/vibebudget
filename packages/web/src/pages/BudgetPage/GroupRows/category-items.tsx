import { AimOutlined, DeleteOutlined } from '@ant-design/icons';
import type { MoreItem } from '#src/components/core/MoreMenu/more-item.ts';
import { editItem } from '#src/components/core/MoreMenu/usual-items.tsx';
import { TARGET_WARNING } from '#src/lib/target-warning.ts';

interface CategoryItems {
  readonly edit: () => void;
  readonly remove: () => void;
  readonly deleteTarget: (() => void) | undefined;
}

export const listCategoryItems = ({ edit, remove, deleteTarget }: CategoryItems): MoreItem[] => [
  editItem(edit),
  ...(deleteTarget
    ? [
        {
          key: 'target',
          icon: <AimOutlined aria-hidden />,
          label: 'Delete target',
          danger: true,
          ask: { warning: TARGET_WARNING, onConfirm: deleteTarget },
        },
      ]
    : []),
  { key: 'delete', icon: <DeleteOutlined aria-hidden />, label: 'Delete', danger: true, onChoose: remove },
];
