import { clsx } from 'clsx';
import styles from '#src/pages/BudgetPage/BudgetTable/BudgetTable.module.css';
import { Checkbox } from 'antd';
import type { RowProperties } from './row-tools.ts';

export function CategoryTick({ category, tools: { ticked, onTick } }: RowProperties) {
  return (
    <Checkbox
      className={clsx(styles['categoryTick'])}
      aria-label={`Select ${category.name}`}
      checked={ticked.has(category.id)}
      onChange={(event) => {
        onTick([category.id], event.target.checked);
      }}
    />
  );
}
