import { EditOutlined } from '@ant-design/icons';
import { MoreMenu } from '#src/components/core/MoreMenu/MoreMenu.tsx';
import { RowTool } from '#src/pages/BudgetPage/RowTool.tsx';
import { listCategoryItems } from './category-items.tsx';
import type { RowProperties } from './row-tools.ts';
import { useCategoryMenu } from './useCategoryMenu.ts';

export function CategoryMenu({ category, tools }: RowProperties) {
  const { hasMouse, isDisabled, edit, remove, deleteTarget } = useCategoryMenu({ category, tools });
  return hasMouse ? (
    <MoreMenu name={category.name} disabled={isDisabled} items={listCategoryItems({ edit, remove, deleteTarget })} />
  ) : (
    <RowTool label={`Edit ${category.name}`} icon={<EditOutlined aria-hidden />} disabled={isDisabled} onClick={edit} />
  );
}
