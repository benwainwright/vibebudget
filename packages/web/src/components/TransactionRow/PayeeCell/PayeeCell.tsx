import { hasText, type Transaction } from '@budget/core';
import { cameAs } from '#src/components/TransactionRow/came-as.ts';
import { PayeeLine } from '#src/components/TransactionRow/PayeeLine/PayeeLine.tsx';
import { PayeeName } from '#src/components/TransactionRow/PayeeName/PayeeName.tsx';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';
import { ScheduleTag } from '#src/components/TransactionRow/ScheduleTag.tsx';
import { TagButtons } from './TagButtons.tsx';

export interface PayeeCellProperties {
  readonly transaction: Transaction;
  readonly context: RowContext;
}

export function PayeeCell({ transaction, context }: PayeeCellProperties) {
  const { recurringId, memo, note } = transaction;
  return (
    <PayeeLine
      name={<PayeeName payee={transaction.payee} listed context={context} />}
      tags={
        <>
          {hasText(recurringId) && <ScheduleTag id={recurringId} name={context.scheduleName.get(recurringId)} />}
          <TagButtons transaction={transaction} context={context} />
        </>
      }
      details={[
        { kind: 'came-as', text: cameAs(transaction, context) },
        { kind: 'memo', text: memo },
        { kind: 'note', text: note },
      ]}
    />
  );
}
