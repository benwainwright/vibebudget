import { isUnsaved } from '#src/cache/temporary-id.ts';
import { CategoryActivity } from '#src/components/features/budget/CategoryActivity/CategoryActivity.tsx';
import { SortableRow } from '#src/components/core/Sortable/SortableRow/SortableRow.tsx';
import { buildPressableRow } from '#src/lib/pressable-row.ts';
import { AssignCell } from './AssignCell.tsx';
import { AvailableCell } from './AvailableCell/AvailableCell.tsx';
import { CategoryNameCell } from './CategoryNameCell.tsx';
import type { RowProperties } from './row-tools.ts';
import { useShownRow } from './useShownRow.ts';

export function CategoryRow(properties: RowProperties) {
  const { watch, shown } = useShownRow(properties);
  const { category, tools } = shown;
  const { month, ticked, onPick } = tools;
  return (
    <SortableRow
      watch={watch}
      data-row-key={category.id}
      data-testid={`category-${category.name}`}
      {...buildPressableRow((isRange) => {
        onPick(category.id, { isOn: !ticked.has(category.id), isRange });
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
