import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { TagButtons } from './TagButtons.tsx';
import type { Transaction } from '@budget/core';
import type { RowContext } from '../row-context.ts';
import { PayeeName } from '../PayeeName/PayeeName.tsx';
import { CameAs } from '../CameAs.tsx';
import { ScheduleTag } from '../ScheduleTag.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { Typography } from 'antd';

export interface PayeeCellProperties {
  readonly transaction: Transaction;
  readonly context: RowContext;
}

export function PayeeCell({ transaction, context }: PayeeCellProperties) {
  return (
    <td className={styles['cPayee']}>
      <PayeeName payee={transaction.payee} listed context={context} />
      <CameAs item={transaction} context={context} />
      {transaction.recurringId && (
        <div>
          <ScheduleTag id={transaction.recurringId} name={context.scheduleName.get(transaction.recurringId)} />
        </div>
      )}
      {transaction.memo && (
        <div>
          <Muted small>{transaction.memo}</Muted>
        </div>
      )}
      {transaction.note && (
        <Typography.Text italic style={{ display: 'block', fontSize: 12, whiteSpace: 'pre-line' }} data-testid="note">
          {transaction.note}
        </Typography.Text>
      )}
      <TagButtons transaction={transaction} context={context} />
    </td>
  );
}
