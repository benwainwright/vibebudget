import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import { type CategoryGroup, required } from '@budget/core';
import type { Editing } from '#src/components/features/budget/CategoryEditor/types.ts';
import { GroupMenu } from './GroupMenu.tsx';
import { RowTool } from '#src/pages/BudgetPage/RowTool.tsx';

interface GroupToolsProperties {
  readonly name: string;
  readonly savedGroup: CategoryGroup | undefined;
  readonly onEdit: (editing: Editing) => void;
}

export function GroupTools({ name, savedGroup, onEdit }: GroupToolsProperties) {
  const edit = (kind: 'new-category' | 'group') => () => {
    onEdit({ kind, group: required(savedGroup) });
  };
  return (
    <>
      <RowTool
        label={`Add category to ${name}`}
        icon={<PlusOutlined aria-hidden />}
        disabled={!savedGroup}
        onClick={edit('new-category')}
      />
      <RowTool
        label={`Edit ${name}`}
        icon={<EditOutlined aria-hidden />}
        disabled={!savedGroup}
        onClick={edit('group')}
      />
      {savedGroup && <GroupMenu group={savedGroup} onEdit={onEdit} />}
    </>
  );
}
