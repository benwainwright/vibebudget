import { Flex } from 'antd';
import { DragHandle } from '../../../../components/Sortable/DragHandle/DragHandle.tsx';
import { CategoryDetails } from '../CategoryDetails/CategoryDetails.tsx';
import { CategoryTick } from '../CategoryTick/CategoryTick.tsx';
import type { RowProperties } from '../row-tools.ts';

export function CategoryNameCell({ category, tools }: RowProperties) {
  return (
    <td>
      <Flex gap={8} align="flex-start">
        <span className="row-tool row-move">
          <DragHandle name={category.name} disabled={tools.isFixed || !tools.savedCategory(category.id)} />
        </span>
        <CategoryTick category={category} tools={tools} />
        <CategoryDetails category={category} tools={tools} />
      </Flex>
    </td>
  );
}
