import { isUnsaved } from '../../../../cache/temporary-id.ts';
import { CategoryActivity } from '../../../../components/CategoryActivity/CategoryActivity.tsx';
import { SortableRow } from '../../../../components/Sortable/SortableRow/SortableRow.tsx';
import { pressableRow } from '../../../../lib/pressable-row.ts';
import { AssignCell } from '../AssignCell/AssignCell.tsx';
import { AvailableCell } from '../AvailableCell/AvailableCell.tsx';
import { CategoryNameCell } from '../CategoryNameCell/CategoryNameCell.tsx';
import type { RowProperties } from '../row-tools.ts';

export function CategoryRow({ category, tools }: RowProperties) {
  const { month, ticked, onTick } = tools;
  return (
    <SortableRow
      data-row-key={category.id}
      data-testid={`category-${category.name}`}
      {...pressableRow(() => {
        onTick([category.id], !ticked.has(category.id));
      })}
    >
      <CategoryNameCell category={category} tools={tools} />
      <AssignCell category={category} tools={tools} />
      <td className="num hide-narrow">
        <CategoryActivity month={month} category={category} disabled={isUnsaved(category.id)} />
      </td>
      <AvailableCell category={category} month={month} />
    </SortableRow>
  );
}
