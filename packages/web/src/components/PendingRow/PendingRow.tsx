import { SettleNow } from './SettleNow/SettleNow.tsx';
import { PendingCategory } from './PendingCategory/PendingCategory.tsx';
import { PendingPayee } from './PendingPayee/PendingPayee.tsx';
import { type PendingTransaction } from '@budget/core';
import type { RowContext } from '../TransactionRow/row-context.ts';
import { pressableRow } from '../../lib/pressable-row.ts';
import { CATEGORY_CELL } from '../TransactionRow/category-cell-class.ts';
import { DateCells } from '../TransactionRow/DateCells/DateCells.tsx';

import { AmountCells } from '../TransactionRow/AmountCells/AmountCells.tsx';

export interface PendingRowProperties {
  readonly payment: PendingTransaction;
  readonly balance?: number | undefined;
  readonly context: RowContext;
}

export function PendingRow({ payment, balance, context }: PendingRowProperties) {
  return (
    <tr
      data-testid={`pending-${payment.payee}`}
      className="app-table-muted"
      {...(payment.payee &&
        pressableRow(() => {
          context.onPayee(payment.payee);
        }, `${CATEGORY_CELL}, .c-act`))}
    >
      <td className="c-pick" />
      <DateCells date={payment.date} accountId={payment.accountId} context={context} />
      <PendingPayee payment={payment} context={context} />
      <PendingCategory payment={payment} context={context} />
      <AmountCells amount={payment.amount} balance={balance} context={context} />
      <SettleNow payment={payment} context={context} />
    </tr>
  );
}
