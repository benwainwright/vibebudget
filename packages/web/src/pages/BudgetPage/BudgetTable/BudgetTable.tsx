import { clsx } from 'clsx';
import styles from './BudgetTable.module.css';
import { SortableLanes } from '../../../components/Sortable/SortableLanes/SortableLanes.tsx';
import { BudgetHead } from '../BudgetHead.tsx';
import type { BudgetViewProperties } from '../BudgetView.tsx';
import { Dragged } from './Dragged/Dragged.tsx';
import { GroupRows } from '../GroupRows/GroupRows.tsx';
import { useBudgetTable } from './useBudgetTable.ts';

export function BudgetTable({ month, view }: BudgetViewProperties) {
  const { lanes, nameOf, inLane, reorderGroups, moveCategory, isExpanded, toggleGroup } = useBudgetTable(view);
  return (
    <SortableLanes lanes={lanes} onReorderLanes={reorderGroups} onMoveItem={moveCategory} overlay={(id) => <Dragged name={nameOf(id)} />}>
      {(shown) => (
        <table className={clsx('app-table', styles['budgetTable'])}>
          <BudgetHead />
          {view.found.map((group) => (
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
