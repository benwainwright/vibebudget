import type { RecurringSummary } from '@budget/core';
import type { TableProps } from 'antd';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { DragHandle } from '#src/components/core/Sortable/DragHandle/DragHandle.tsx';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { LastSeen } from './LastSeen.tsx';
import { NarrowDetails } from './NarrowDetails.tsx';
import { NextDue } from './NextDue.tsx';
import { ScheduleButtons } from './ScheduleButtons.tsx';
import { ScheduleName } from './ScheduleName.tsx';
import type { Schedules } from './useRecurringPage.ts';

type Columns = NonNullable<TableProps<RecurringSummary>['columns']>;

const WIDTHS = { order: '2.5rem', last: '7.8125rem', next: '12.5rem', actions: '8.5rem' };

const wideColumns = (schedules: Schedules): Columns => [
  {
    title: 'Last seen',
    key: 'last',
    width: WIDTHS.last,
    ...schedules.sortable('last'),
    render: (_item, series) => <LastSeen series={series} />,
  },
  {
    title: 'Next due',
    key: 'next',
    width: WIDTHS.next,
    ...schedules.sortable('next'),
    render: (_item, series) => <NextDue series={series} today={schedules.today} />,
  },
  {
    title: <SpokenOnly>Actions</SpokenOnly>,
    key: 'actions',
    width: WIDTHS.actions,
    align: 'right',
    render: (_item, series) => <ScheduleButtons series={series} {...schedules} />,
  },
];

export const scheduleColumns = (schedules: Schedules): Columns => [
  {
    title: <SpokenOnly>Move</SpokenOnly>,
    key: 'order',
    width: WIDTHS.order,
    render: (_item, series) => (
      <DragHandle name={series.name} disabled={isUnsaved(series.id) || !schedules.canReorder} />
    ),
  },
  {
    title: 'Scheduled payment',
    key: 'name',
    rowScope: 'row',
    ...schedules.sortable('name'),
    render: (_item, series) => (
      <>
        <ScheduleName
          series={series}
          categories={schedules.categories}
          isPhone={schedules.isPhone}
        />
        {schedules.isNarrow && <NarrowDetails series={series} schedules={schedules} />}
      </>
    ),
  },
  ...(schedules.isNarrow ? [] : wideColumns(schedules)),
];
