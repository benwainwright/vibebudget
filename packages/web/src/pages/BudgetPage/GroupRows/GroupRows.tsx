import type { BudgetGroupLine, Month } from '@budget/core';
import { SortableBody } from '#src/components/core/Sortable/SortableBody/SortableBody.tsx';
import { SortableLane } from '#src/components/core/Sortable/SortableLane/SortableLane.tsx';
import type { BudgetView } from '#src/pages/BudgetPage/useBudgetView.ts';
import { CategoryRow } from './CategoryRow.tsx';
import { GroupHeading } from './GroupHeading.tsx';
import { useGroupRows } from './useGroupRows.ts';

export interface GroupRowsProperties {
  readonly month: Month;
  readonly group: BudgetGroupLine;
  readonly view: BudgetView;
  readonly expanded: boolean;
  readonly onToggle: (groupId: string) => void;
}

export function GroupRows({ month, group, view, expanded, onToggle }: GroupRowsProperties) {
  const { tools, savedGroup } = useGroupRows({ month, group, view });
  return (
    <SortableBody id={group.id}>
      <GroupHeading
        group={group}
        savedGroup={savedGroup}
        tools={tools}
        expanded={expanded}
        onToggle={onToggle}
      />
      <SortableLane id={group.id}>
        {(expanded ? group.categories : []).map((category) => (
          <CategoryRow key={category.id} category={category} tools={tools} />
        ))}
      </SortableLane>
    </SortableBody>
  );
}
