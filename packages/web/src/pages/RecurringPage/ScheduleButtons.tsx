import { StopOutlined } from '@ant-design/icons';
import type { RecurringSummary } from '@budget/core';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import type { MoreItem } from '#src/components/core/MoreMenu/more-item.ts';
import { MoreMenu } from '#src/components/core/MoreMenu/MoreMenu.tsx';
import { deleteItem, editItem } from '#src/components/core/MoreMenu/usual-items.tsx';
import { scheduleWarning } from './schedule-warning.ts';
import { isInactive } from './sorting.ts';
import type { Schedules } from './useRecurringPage.ts';

interface ScheduleButtonsProperties extends Pick<
  Schedules,
  'today' | 'setEditing' | 'cancel' | 'remove'
> {
  readonly series: RecurringSummary;
}

const stopItem = (series: RecurringSummary, onConfirm: () => void): MoreItem => ({
  key: 'stop',
  icon: <StopOutlined aria-hidden />,
  label: 'Stop',
  ask: {
    warning: `Stop ${series.name}? Its last payment becomes today, so nothing more is due.`,
    confirmText: 'Stop it',
    cancelText: 'Keep it',
    onConfirm,
  },
});

export function ScheduleButtons({
  series,
  today,
  setEditing,
  cancel,
  remove,
}: Readonly<ScheduleButtonsProperties>) {
  const stop = stopItem(series, () => {
    cancel.mutate(series);
  });
  return (
    <MoreMenu
      name={series.name}
      disabled={isUnsaved(series.id)}
      items={[
        editItem(() => {
          setEditing(series);
        }),
        ...(isInactive(series, today) ? [] : [stop]),
        deleteItem(scheduleWarning(series), () => {
          remove(series);
        }),
      ]}
    />
  );
}
