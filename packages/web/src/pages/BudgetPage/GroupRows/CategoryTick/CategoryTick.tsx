import { Checkbox } from 'antd';
import type { RowProperties } from '../row-tools.ts';

export function CategoryTick({ category, tools: { ticked, onTick } }: RowProperties) {
  return (
    <Checkbox
      className="category-tick"
      aria-label={`Select ${category.name}`}
      checked={ticked.has(category.id)}
      onChange={(event) => {
        onTick([category.id], event.target.checked);
      }}
    />
  );
}
