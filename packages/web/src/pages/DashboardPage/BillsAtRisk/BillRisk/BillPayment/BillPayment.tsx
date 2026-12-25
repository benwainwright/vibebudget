import type { ScheduledPayment } from '@budget/core';
import { Flex, Tag, Typography } from 'antd';
import { formatDate, money } from '../../../../../lib/format.ts';

interface BillPaymentProperties {
  readonly payment: ScheduledPayment;
}

export function BillPayment({ payment }: BillPaymentProperties) {
  return (
    <Flex gap={6} align="center" style={{ paddingLeft: 22 }}>
      <Typography.Text style={{ fontSize: 12 }}>
        {payment.name}, {money(-(payment.amount as number))} on {formatDate(payment.date)}
      </Typography.Text>
      {payment.status === 'late' && <Tag color="red">Late</Tag>}
    </Flex>
  );
}
