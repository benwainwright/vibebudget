import { clsx } from 'clsx';
import styles from './BudgetTable.module.css';
import { SortableLanes } from '#src/components/core/Sortable/SortableLanes/SortableLanes.tsx';
import { BudgetHead } from '#src/pages/BudgetPage/BudgetHead.tsx';
import type { BudgetViewProperties } from '#src/pages/BudgetPage/BudgetView.tsx';
import { Dragged } from './Dragged/Dragged.tsx';
import { GroupRows } from '#src/pages/BudgetPage/GroupRows/GroupRows.tsx';
import { useBudgetTable } from './useBudgetTable.ts';

export function BudgetTable({ month, view }: BudgetViewProperties) {
  const { drawn, lanes, nameOf, inLane, reorderGroups, moveCategory, isExpanded, toggleGroup } =
    useBudgetTable(view);
  return (
    <SortableLanes
      lanes={lanes}
      onReorderLanes={reorderGroups}
      onMoveItem={moveCategory}
      overlay={(id) => <Dragged name={nameOf(id)} />}
    >
      {(shown) => (
        <table
          aria-label="Budget"
          className={clsx('app-table', styles['budgetTable'])}
          data-arranging={view.isArranging}
        >
          <BudgetHead />
          {drawn.map((group) => (
            <GroupRows
              key={group.id}
              month={month}
              group={inLane(group, shown)}
              view={view}
              expanded={isExpanded(group.id)}
              onToggle={toggleGroup}
            />
          ))}
        </table>
      )}
    </SortableLanes>
  );
}
