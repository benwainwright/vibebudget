import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { CategoryGroup } from '@budget/core';
import { MoreMenu } from '#src/components/core/MoreMenu/MoreMenu.tsx';
import { editItem } from '#src/components/core/MoreMenu/usual-items.tsx';
import type { Editing } from '#src/components/features/budget/CategoryEditor/types.ts';
import { RowTool } from '#src/pages/BudgetPage/RowTool.tsx';
import { useGroupTools } from './useGroupTools.ts';

export interface GroupToolsProperties {
  readonly name: string;
  readonly savedGroup: CategoryGroup | undefined;
  readonly onEdit: (editing: Editing) => void;
}

export function GroupTools({ name, savedGroup, onEdit }: GroupToolsProperties) {
  const { hasMouse, isDisabled, add, edit, remove } = useGroupTools({ savedGroup, onEdit });
  if (hasMouse) {
    const items = [
      { key: 'add', icon: <PlusOutlined aria-hidden />, label: 'Add category', onChoose: add },
      editItem(edit),
      { key: 'delete', icon: <DeleteOutlined aria-hidden />, label: 'Delete', danger: true, onChoose: remove },
    ];
    return <MoreMenu name={name} disabled={isDisabled} items={items} />;
  }
  return (
    <>
      <RowTool label={`Add category to ${name}`} icon={<PlusOutlined aria-hidden />} disabled={isDisabled} onClick={add} />
      <RowTool label={`Edit ${name}`} icon={<EditOutlined aria-hidden />} disabled={isDisabled} onClick={edit} />
    </>
  );
}
