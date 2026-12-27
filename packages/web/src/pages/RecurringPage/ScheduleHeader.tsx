import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import type { Schedules } from './useRecurringPage.ts';

type ScheduleHeaderProperties = Readonly<Pick<Schedules, 'setIsFinding' | 'setEditing'>>;

export function ScheduleHeader({ setIsFinding, setEditing }: ScheduleHeaderProperties) {
  return (
    <PageHeader
      title="Scheduled payments"
      extra={
        <>
          <Button
            icon={<SearchOutlined aria-hidden />}
            onClick={() => {
              setIsFinding(true);
            }}
          >
            Find possible scheduled payments
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined aria-hidden />}
            onClick={() => {
              setEditing('new');
            }}
          >
            Add scheduled payment
          </Button>
        </>
      }
    />
  );
}
