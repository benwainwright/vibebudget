import { hasText, type RecurringSummary } from '@budget/core';
import { Flex, Typography, Tag } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { ChangePayment } from '#src/components/domain/payments/ChangePayment/ChangePayment.tsx';
import { ChangedNote } from '#src/components/domain/payments/ChangedNote.tsx';

interface NextDueProperties {
  readonly series: RecurringSummary;
  readonly today: string;
}

export function NextDue({ series, today }: NextDueProperties) {
  if (!hasText(series.nextDue)) {
    return null;
  }
  return (
    <Flex vertical style={{ maxWidth: 260 }}>
      <Flex gap={6} align="center">
        <Typography.Text>{formatDate(series.nextDue)}</Typography.Text>
        {series.nextDue < today && <Tag color="red">Overdue</Tag>}
        {series.next && <ChangePayment payment={series.next} />}
      </Flex>
      {series.next && <ChangedNote payment={series.next} />}
    </Flex>
  );
}
