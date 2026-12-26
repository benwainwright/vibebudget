import { hasText } from '@budget/core';
import { Tag } from 'antd';
import { cameAs } from '#src/components/TransactionRow/came-as.ts';
import { PayeeLine } from '#src/components/TransactionRow/PayeeLine/PayeeLine.tsx';
import { PayeeName } from '#src/components/TransactionRow/PayeeName/PayeeName.tsx';
import { ScheduleTag } from '#src/components/TransactionRow/ScheduleTag.tsx';
import type { PendingRowProperties } from './PendingRow.tsx';

type PendingPayeeProperties = Readonly<Pick<PendingRowProperties, 'payment' | 'context'>>;

export function PendingPayee({ payment, context }: PendingPayeeProperties) {
  return (
    <PayeeLine
      name={<PayeeName payee={payment.payee} listed={context.payees.has(payment.payee)} context={context} />}
      tags={
        <>
          <Tag>Pending</Tag>
          {hasText(payment.typedId) && (
            <Tag color="green" title="Paired with what you typed in, which it becomes when it settles">
              Typed in
            </Tag>
          )}
          {hasText(payment.recurringId) && <ScheduleTag id={payment.recurringId} name={context.scheduleName.get(payment.recurringId)} />}
        </>
      }
      details={[{ kind: 'came-as', text: cameAs(payment, context) }]}
    />
  );
}
