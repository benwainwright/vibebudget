import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { CategoryGroup } from '@budget/core';
import type { Editing } from '#src/components/features/budget/CategoryEditor/types.ts';
import { RowContextMenu } from '#src/components/core/RowMenu/RowContextMenu.tsx';

interface GroupMenuProperties {
  readonly group: CategoryGroup;
  readonly onEdit: (editing: Editing) => void;
}

export function GroupMenu({ group, onEdit }: GroupMenuProperties) {
  const edit = (editing: Editing) => () => {
    onEdit(editing);
  };
  return (
    <RowContextMenu
      items={[
        {
          key: 'add',
          icon: <PlusOutlined aria-hidden />,
          label: 'Add category',
          onClick: edit({ kind: 'new-category', group }),
        },
        {
          key: 'edit',
          icon: <EditOutlined aria-hidden />,
          label: 'Edit',
          onClick: edit({ kind: 'group', group }),
        },
        {
          key: 'delete',
          icon: <DeleteOutlined aria-hidden />,
          label: 'Delete group',
          danger: true,
          onClick: edit({ kind: 'group', group, isDeleting: true }),
        },
      ]}
    />
  );
}
