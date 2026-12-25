import { StopOutlined } from '@ant-design/icons';
import type { RecurringSummary } from '@budget/core';
import { Button, Popconfirm } from 'antd';
import { isUnsaved } from '../../cache/temporary-id.ts';
import type { Schedules } from './useRecurringPage.ts';

interface CancelScheduleProperties extends Pick<Schedules, 'cancel'> {
  readonly series: RecurringSummary;
}

export function CancelSchedule({ series, cancel }: Readonly<CancelScheduleProperties>) {
  return (
    <Popconfirm
      title={`Cancel ${series.name}?`}
      description="Its last payment becomes today, so nothing more is due."
      okText="Cancel it"
      cancelText="Keep it"
      onConfirm={() => {
        cancel.mutate(series);
      }}
    >
      <Button type="text" icon={<StopOutlined aria-hidden />} aria-label={`Cancel ${series.name}`} disabled={isUnsaved(series.id)} />
    </Popconfirm>
  );
}
