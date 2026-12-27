import { clsx } from 'clsx';
import styles from '#src/pages/BudgetPage/BudgetTable/BudgetTable.module.css';
import { Flex } from 'antd';
import { DragHandle } from '#src/components/core/Sortable/DragHandle/DragHandle.tsx';
import { CategoryDetails } from './CategoryDetails.tsx';
import { CategoryTick } from './CategoryTick.tsx';
import type { RowProperties } from './row-tools.ts';

export function CategoryNameCell({ category, tools }: RowProperties) {
  return (
    <th scope="row">
      <Flex gap={8} align="flex-start">
        <span className={clsx(styles['rowTool'], styles['rowMove'])}>
          <DragHandle
            name={category.name}
            disabled={tools.isFixed || !tools.savedCategory(category.id)}
          />
        </span>
        <CategoryTick category={category} tools={tools} />
        <CategoryDetails category={category} tools={tools} />
      </Flex>
    </th>
  );
}
