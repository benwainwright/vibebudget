import { Explained } from '#src/components/core/Explained/Explained.tsx';
import { hasText } from '@budget/core';
import { Tag } from 'antd';
import { SettleButton } from '#src/components/domain/transactions/SettleButton.tsx';
import { cameAs } from '#src/components/domain/transactions/TransactionRow/came-as.ts';
import { PayeeLine } from '#src/components/domain/transactions/TransactionRow/PayeeLine/PayeeLine.tsx';
import { PayeeName } from '#src/components/domain/transactions/TransactionRow/PayeeName/PayeeName.tsx';
import { ScheduleTag } from '#src/components/domain/transactions/TransactionRow/ScheduleTag.tsx';
import type { PendingRowProperties } from './PendingRow.tsx';

type PendingPayeeProperties = Readonly<Pick<PendingRowProperties, 'payment' | 'context'>>;

export function PendingPayee({ payment, context }: PendingPayeeProperties) {
  const { payee, typedId, recurringId } = payment;
  const isRoomy = context.layout !== 'phone';
  return (
    <PayeeLine
      name={
        <PayeeName payee={payee} listed={isRoomy && context.payees.has(payee)} context={context} />
      }
      tags={
        <>
          <Tag>Pending</Tag>
          {hasText(typedId) && (
            <Explained
              label="Typed in"
              text="Paired with what you typed in, which it becomes when it settles."
            >
              <Tag color="green">Typed in</Tag>
            </Explained>
          )}
          {isRoomy && hasText(recurringId) && (
            <ScheduleTag id={recurringId} name={context.scheduleName.get(recurringId)} />
          )}
        </>
      }
      details={isRoomy ? [{ kind: 'came-as', text: cameAs(payment, context) }] : []}
      action={
        context.hasMouse && (
          <SettleButton
            className="row-action"
            payment={payment}
            onSettle={context.actions.settle}
          />
        )
      }
    />
  );
}
