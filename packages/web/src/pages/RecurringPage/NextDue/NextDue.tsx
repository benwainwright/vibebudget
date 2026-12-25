import type { RecurringSummary } from '@budget/core';
import { Flex, Typography, Tag } from 'antd';
import { formatDate } from '../../../lib/format.ts';
import { ChangePayment } from '../../../components/ChangePayment/ChangePayment.tsx';
import { CalendarOutlined } from '@ant-design/icons';
import { ChangedNote } from '../../../components/ChangedNote/ChangedNote.tsx';

interface NextDueProperties {
  readonly series: RecurringSummary;
  readonly today: string;
}

export function NextDue({ series, today }: NextDueProperties) {
  if (!series.nextDue) return null;
  return (
    <Flex vertical style={{ maxWidth: 260 }}>
      <Flex gap={6} align="center">
        <Typography.Text>{formatDate(series.nextDue)}</Typography.Text>
        {series.nextDue < today && <Tag color="orange">Late</Tag>}
        {series.next && <ChangePayment payment={series.next} icon={<CalendarOutlined aria-hidden />} />}
      </Flex>
      {series.next && <ChangedNote payment={series.next} />}
    </Flex>
  );
}
