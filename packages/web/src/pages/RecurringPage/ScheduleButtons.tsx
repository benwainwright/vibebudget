import { CalendarOutlined, StopOutlined } from '@ant-design/icons';
import type { ExpectedPayment, RecurringSummary } from '@budget/core';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import type { MoreItem } from '#src/components/core/MoreMenu/more-item.ts';
import { MoreMenu } from '#src/components/core/MoreMenu/MoreMenu.tsx';
import { deleteItem, editItem } from '#src/components/core/MoreMenu/usual-items.tsx';
import { ChangePanel } from '#src/components/domain/payments/ChangePayment/ChangePanel.tsx';
import { useChangePayment } from '#src/components/domain/payments/ChangePayment/useChangePayment.ts';
import { formatDate } from '#src/lib/format.ts';
import { isInactive } from '#src/lib/inactive-schedule.ts';
import { describeScheduleWarning } from './schedule-warning.ts';
import type { Schedules } from './useRecurringPage.ts';

interface ScheduleButtonsProperties extends Pick<Schedules, 'today' | 'setEditing' | 'cancel' | 'remove'> {
  readonly series: RecurringSummary;
}

const stopItem = (series: RecurringSummary, onConfirm: () => void): MoreItem => ({
  key: 'stop',
  icon: <StopOutlined aria-hidden />,
  label: 'Stop',
  ask: {
    warning: `Stop ${series.name}? Its last payment becomes today, so nothing more is due.`,
    confirmText: 'Stop',
    onConfirm,
  },
});

const changeItem = ({ date }: ExpectedPayment, onChoose: () => void): MoreItem => ({
  key: 'change',
  icon: <CalendarOutlined aria-hidden />,
  label: `Change the payment due ${formatDate(date)}`,
  onChoose,
});

export function ScheduleButtons({ series, today, setEditing, cancel, remove }: Readonly<ScheduleButtonsProperties>) {
  const { open, setOpen } = useChangePayment();
  const { next } = series;
  const edit = editItem(() => {
    setEditing(series);
  });
  const change =
    next &&
    changeItem(next, () => {
      setOpen(true);
    });
  const stop = stopItem(series, () => {
    cancel.mutate(series);
  });
  const askDelete = deleteItem(describeScheduleWarning(series), () => {
    remove(series);
  });
  const items = [edit, ...(change ? [change] : []), ...(isInactive(series, today) ? [] : [stop]), askDelete];
  return (
    <>
      <MoreMenu name={series.name} disabled={isUnsaved(series.id)} items={items} />
      {next && <ChangePanel open={open} setOpen={setOpen} payment={next} />}
    </>
  );
}
