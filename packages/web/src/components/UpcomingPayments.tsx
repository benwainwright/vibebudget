import type { ExpectedPayment } from '@budget/core';
import { Flex, Tag, Typography } from 'antd';
import { Link } from 'react-router';
import { formatDate } from '../format.ts';
import { clause, searchLink } from '../searchLink.ts';
import { Amount, Muted } from '../ui.tsx';
import { ChangedNote, ChangePayment } from './ChangePayment.tsx';
import { OverduePayment } from './OverduePayment.tsx';

/** Scheduled payments still to come, each of which can be changed, and overdue ones, which can be matched or dismissed. */
export function UpcomingPayments({ payments }: { payments: readonly ExpectedPayment[] }) {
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
