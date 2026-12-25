import { HolderOutlined } from '@ant-design/icons';
import { SortableLanes } from '../../../components/Sortable/SortableLanes/SortableLanes.tsx';
import { BudgetHead } from '../BudgetHead/BudgetHead.tsx';
import type { BudgetViewProperties } from '../BudgetView/BudgetView.tsx';
import { GroupRows } from '../GroupRows/GroupRows.tsx';
import { useBudgetTable } from './useBudgetTable.ts';

export function BudgetTable({ month, view }: BudgetViewProperties) {
  const { lanes, nameOf, inLane, reorderGroups, moveCategory, isExpanded, toggleGroup } = useBudgetTable(view);
  return (
    <SortableLanes
      lanes={lanes}
      onReorderLanes={reorderGroups}
      onMoveItem={moveCategory}
      overlay={(id) => (
        <div className="drag-overlay">
          <HolderOutlined aria-hidden />
          {nameOf(id)}
        </div>
      )}
    >
      {(shown) => (
        <table className="app-table budget-table">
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
