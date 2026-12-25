import { EditOutlined } from '@ant-design/icons';
import type { RecurringSummary } from '@budget/core';
import { Button, Flex } from 'antd';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { DeleteButton } from '../../components/DeleteButton/DeleteButton.tsx';
import { CancelSchedule } from './CancelSchedule.tsx';
import { isInactive } from './sorting.ts';
import type { Schedules } from './useRecurringPage.ts';

interface ScheduleButtonsProperties extends Pick<Schedules, 'today' | 'setEditing' | 'cancel' | 'remove'> {
  readonly series: RecurringSummary;
}

export function ScheduleButtons({ series, today, setEditing, cancel, remove }: Readonly<ScheduleButtonsProperties>) {
  return (
    <Flex gap={4} justify="flex-end">
      <Button
        type="text"
        icon={<EditOutlined aria-hidden />}
        aria-label={`Edit ${series.name}`}
        disabled={isUnsaved(series.id)}
        onClick={() => {
          setEditing(series);
        }}
      />
      {!isInactive(series, today) && <CancelSchedule series={series} cancel={cancel} />}
      <DeleteButton
        label={`Delete ${series.name}`}
        warning={`Delete ${series.name}? Its transactions stay, no longer linked to it.`}
        disabled={isUnsaved(series.id)}
        onConfirm={() => {
          remove.mutate(series.id);
        }}
      />
    </Flex>
  );
}
