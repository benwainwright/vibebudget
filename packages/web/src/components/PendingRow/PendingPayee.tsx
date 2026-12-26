import { hasText } from '@budget/core';
import { Tag } from 'antd';
import { SettleButton } from '#src/components/SettleButton.tsx';
import { cameAs } from '#src/components/TransactionRow/came-as.ts';
import { PayeeLine } from '#src/components/TransactionRow/PayeeLine/PayeeLine.tsx';
import { PayeeName } from '#src/components/TransactionRow/PayeeName/PayeeName.tsx';
import { ScheduleTag } from '#src/components/TransactionRow/ScheduleTag.tsx';
import type { PendingRowProperties } from './PendingRow.tsx';

type PendingPayeeProperties = Readonly<Pick<PendingRowProperties, 'payment' | 'context'>>;

export function PendingPayee({ payment, context }: PendingPayeeProperties) {
  const { payee, typedId, recurringId } = payment;
  const isRoomy = context.layout !== 'phone';
  return (
    <PayeeLine
      name={<PayeeName payee={payee} listed={isRoomy && context.payees.has(payee)} context={context} />}
      tags={
        <>
          <Tag>Pending</Tag>
          {isRoomy && hasText(typedId) && (
            <Tag color="green" title="Paired with what you typed in, which it becomes when it settles">
              Typed in
            </Tag>
          )}
          {isRoomy && hasText(recurringId) && <ScheduleTag id={recurringId} name={context.scheduleName.get(recurringId)} />}
        </>
      }
      details={isRoomy ? [{ kind: 'came-as', text: cameAs(payment, context) }] : []}
      action={context.hasMouse && <SettleButton className="row-action" payment={payment} onSettle={context.actions.settle} />}
    />
  );
}
