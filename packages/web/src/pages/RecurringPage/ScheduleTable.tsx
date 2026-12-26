import type { RecurringSummary } from '@budget/core';
import { Table } from 'antd';
import { SortableList } from '#src/components/Sortable/SortableList.tsx';
import { SortableRow } from '#src/components/Sortable/SortableRow/SortableRow.tsx';
import { rowTestId } from '#src/lib/row-test-id.ts';
import { scrollBeyond } from '#src/lib/scroll-sideways.ts';
import { scheduleColumns } from './schedule-columns.tsx';
import type { Schedules } from './useRecurringPage.ts';

const NARROWEST_TABLE = 800;
const NARROW = { size: 'small' } as const;
const WIDE = { scroll: scrollBeyond(NARROWEST_TABLE) } as const;

interface ScheduleTableProperties {
  readonly schedules: Schedules;
}

export function ScheduleTable({ schedules }: ScheduleTableProperties) {
  const { isNarrow, list, drawn, recurring, reorder, onChange } = schedules;
  return (
    <SortableList ids={list.map((series) => series.id)} onReorder={reorder.mutate}>
      <Table<RecurringSummary>
        {...(isNarrow ? NARROW : WIDE)}
        components={{ body: { row: SortableRow } }}
        tableLayout="fixed"
        rowKey="id"
        dataSource={drawn}
        loading={recurring.isPending}
        pagination={false}
        onChange={onChange}
        showSorterTooltip={false}
        onRow={rowTestId((series) => `recurring-${series.name}`)}
        locale={{ emptyText: recurring.data ? 'No scheduled transactions yet.' : ' ' }}
        columns={scheduleColumns(schedules)}
      />
    </SortableList>
  );
}
