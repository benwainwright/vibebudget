import type { ExpectedPayment } from '@budget/core';
import { Flex, Typography, Tag } from 'antd';
import { formatDate } from '../../lib/format.ts';
import { Link } from 'react-router';
import { searchLink, clause } from '../../lib/search-link.ts';
import { OverduePayment } from '../OverduePayment/OverduePayment.tsx';
import { ChangePayment } from '../ChangePayment/ChangePayment.tsx';
import { Muted } from '../Muted/Muted.tsx';
import { Amount } from '../Amount/Amount.tsx';
import { ChangedNote } from '../ChangedNote/ChangedNote.tsx';

interface UpcomingPaymentsProperties {
  readonly payments: readonly ExpectedPayment[];
}

export function UpcomingPayments({ payments }: UpcomingPaymentsProperties) {
  return (
    <Flex vertical gap={6} data-testid="upcoming">
      {payments.map((payment) => (
        <Flex key={`${payment.recurringId}-${payment.due}`} vertical>
          <Flex justify="space-between" gap={8} align="center">
            <Flex gap={6} align="center" wrap>
              <Typography.Text style={{ minWidth: 90 }}>{formatDate(payment.date)}</Typography.Text>
              <Link to={searchLink(clause('schedule', payment.name))}>{payment.name}</Link>
              {payment.status === 'late' && (
                <>
                  <Tag color="red" title="Its date has passed and no transaction has matched it yet">
                    Overdue
                  </Tag>
                  <OverduePayment payment={payment} />
                </>
              )}
              <ChangePayment payment={payment} />
            </Flex>
            {payment.amount === null ? <Muted small>Any amount</Muted> : <Amount value={payment.amount} />}
          </Flex>
          <ChangedNote payment={payment} />
        </Flex>
      ))}
    </Flex>
  );
}
