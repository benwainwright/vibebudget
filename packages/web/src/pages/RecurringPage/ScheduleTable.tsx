import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';
import type { RecurringSummary } from '@budget/core';
import { SortableList } from '#src/components/core/Sortable/SortableList.tsx';
import { SortableRow } from '#src/components/core/Sortable/SortableRow/SortableRow.tsx';
import { rowTestId } from '#src/lib/row-test-id.ts';
import { NoSchedules } from './NoSchedules.tsx';
import { scheduleColumns } from './schedule-columns.tsx';
import type { Schedules } from './useRecurringPage.ts';

interface ScheduleTableProperties {
  readonly schedules: Schedules;
}

export function ScheduleTable({ schedules }: ScheduleTableProperties) {
  const { isNarrow, list, drawn, recurring, reorder, onChange } = schedules;
  return (
    <SortableList ids={list.map((series) => series.id)} onReorder={reorder.mutate}>
      <DataTable<RecurringSummary>
        className="page-table"
        size={isNarrow ? 'small' : undefined}
        label="Scheduled payments"
        components={{ body: { row: SortableRow } }}
        tableLayout="fixed"
        rowKey="id"
        dataSource={drawn}
        loading={recurring.isPending}
        onChange={onChange}
        showSorterTooltip={false}
        onRow={rowTestId((series) => `recurring-${series.name}`)}
        locale={{
          emptyText: recurring.data ? <NoSchedules setEditing={schedules.setEditing} /> : ' ',
        }}
        columns={scheduleColumns(schedules)}
      />
    </SortableList>
  );
}
