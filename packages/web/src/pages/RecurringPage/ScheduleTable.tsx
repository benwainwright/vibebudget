import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';
import type { RecurringSummary } from '@budget/core';
import { SortableList } from '#src/components/core/Sortable/SortableList.tsx';
import { SortableRow } from '#src/components/core/Sortable/SortableRow/SortableRow.tsx';
import { createRowTestId } from '#src/lib/row-test-id.ts';
import { NoActiveSchedules } from './NoActiveSchedules.tsx';
import { NoSchedules } from './NoSchedules.tsx';
import { listScheduleColumns } from './schedule-columns.tsx';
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
        isLoading={recurring.isPending}
        onChange={onChange}
        onRow={createRowTestId((series) => `recurring-${series.name}`)}
        empty={schedules.hasSchedules ? <NoActiveSchedules {...schedules} /> : <NoSchedules {...schedules} />}
        columns={listScheduleColumns(schedules)}
      />
    </SortableList>
  );
}
