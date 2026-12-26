import type { BudgetGroupLine, Month } from '@budget/core';
import { SortableBody } from '#src/components/Sortable/SortableBody/SortableBody.tsx';
import { SortableLane } from '#src/components/Sortable/SortableLane/SortableLane.tsx';
import type { BudgetView } from '#src/pages/BudgetPage/useBudgetView.ts';
import { CategoryRow } from './CategoryRow.tsx';
import { GroupHeading } from './GroupHeading.tsx';
import { useGroupRows } from './useGroupRows.ts';
import { useShownGroup } from './useShownGroup.ts';

export interface GroupRowsProperties {
  readonly month: Month;
  readonly group: BudgetGroupLine;
  readonly view: BudgetView;
  readonly expanded: boolean;
  readonly onToggle: (groupId: string) => void;
}

export function GroupRows(properties: GroupRowsProperties) {
  const { watch, shown } = useShownGroup(properties);
  const { month, group, view, expanded, onToggle } = shown;
  const { tools, savedGroup } = useGroupRows({ month, group, view });
  return (
    <SortableBody id={group.id} watch={watch}>
      <GroupHeading group={group} savedGroup={savedGroup} tools={tools} expanded={expanded} onToggle={onToggle} />
      <SortableLane id={group.id}>
        {(expanded ? group.categories : []).map((category) => (
          <CategoryRow key={category.id} category={category} tools={tools} />
        ))}
      </SortableLane>
    </SortableBody>
  );
}
