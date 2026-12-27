import { clsx } from 'clsx';
import styles from '#src/pages/BudgetPage/BudgetTable/BudgetTable.module.css';
import { Checkbox } from 'antd';
import type { RowProperties } from './row-tools.ts';

export function CategoryTick({ category, tools: { ticked, onPick } }: RowProperties) {
  return (
    <Checkbox
      className={clsx(styles['categoryTick'])}
      aria-label={`Choose ${category.name}`}
      checked={ticked.has(category.id)}
      onChange={(event) => {
        onPick(category.id, { isOn: event.target.checked, isRange: event.nativeEvent.shiftKey });
      }}
    />
  );
}
