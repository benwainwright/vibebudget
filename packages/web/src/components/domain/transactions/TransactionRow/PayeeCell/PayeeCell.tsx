import { Muted } from '#src/components/core/Muted.tsx';
import { hasText, type Transaction } from '@budget/core';
import { getCameAs } from '#src/components/domain/transactions/TransactionRow/came-as.ts';
import { PayeeLine } from '#src/components/domain/transactions/TransactionRow/PayeeLine/PayeeLine.tsx';
import { PayeeName } from '#src/components/domain/transactions/TransactionRow/PayeeName/PayeeName.tsx';
import { PayeeTagButtons } from '#src/components/domain/transactions/TransactionRow/PayeeTagButtons.tsx';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { ScheduleTag } from '#src/components/domain/transactions/TransactionRow/ScheduleTag.tsx';
import { PayeeHints } from './PayeeHints.tsx';
import { TagButtons } from './TagButtons.tsx';

export interface PayeeCellProperties {
  readonly transaction: Transaction;
  readonly context: RowContext;
}

export function PayeeCell({ transaction, context }: PayeeCellProperties) {
  const { payee, recurringId, memo, note, pending } = transaction;
  if (context.layout === 'phone') {
    return (
      <PayeeLine
        name={<PayeeName payee={payee} context={context} />}
        tags={<PayeeHints transaction={transaction} context={context} />}
        details={[]}
      />
    );
  }
  const came = { kind: 'came-as', text: getCameAs(transaction, context) } as const;
  return (
    <PayeeLine
      name={<PayeeName payee={payee} context={context} />}
      tags={
        <>
          {pending === true && <Muted small>Pending</Muted>}
          <PayeeTagButtons payee={payee} context={context} />
          {hasText(recurringId) && <ScheduleTag id={recurringId} name={context.scheduleName.get(recurringId)} />}
          <TagButtons transaction={transaction} context={context} />
        </>
      }
      details={context.layout === 'table' ? [came] : [came, { kind: 'memo', text: memo }, { kind: 'note', text: note }]}
    />
  );
}
