import { Flex, Typography } from 'antd';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { formatDate } from '#src/lib/format.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import type { SettleProperties } from './Settle.tsx';

type DueNoteProperties = Readonly<Pick<SettleProperties, 'payment'>>;

export function DueNote({ payment }: DueNoteProperties) {
  return (
    <Flex vertical gap={2}>
      <Typography.Text>
        {payment.amount !== null && (
          <>
            <Amount value={payment.amount} /> was{' '}
          </>
        )}
        {payment.amount === null ? 'Due' : 'due'} on {formatDate(payment.date)}, and no transaction
        has matched it.
      </Typography.Text>
      <Muted small>
        If it arrived, pick the transaction that paid it. If it isn’t coming, dismiss it: later
        payments stay scheduled.
      </Muted>
    </Flex>
  );
}
