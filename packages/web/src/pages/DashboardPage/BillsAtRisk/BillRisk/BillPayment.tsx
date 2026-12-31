import { requirePresent } from '@budget/core';
import type { ScheduledPayment } from '@budget/core';
import { Flex, Tag, Typography } from 'antd';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';

interface BillPaymentProperties {
  readonly payment: ScheduledPayment;
}

export function BillPayment({ payment }: BillPaymentProperties) {
  return (
    <Flex gap={6} align="center" style={{ paddingLeft: 22 }}>
      <Typography.Text style={{ fontSize: '0.75rem' }}>
        {payment.name}, {formatMoneyAmount(-requirePresent(payment.amount))} on {formatDate(payment.date)}
      </Typography.Text>
      {payment.status === 'late' && <Tag color="red">Overdue</Tag>}
    </Flex>
  );
}
