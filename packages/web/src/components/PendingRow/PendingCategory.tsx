import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { SPLIT_CATEGORY_ID } from '@budget/core';
import { Muted } from '#src/components/Muted.tsx';
import { LazyCategorySelect } from '#src/components/LazyCategorySelect/LazyCategorySelect.tsx';
import { toChoice, fromChoice } from '#src/components/CategorySelect/category-options.tsx';
import { transferTargets } from '#src/components/TransactionRow/transfer-targets.ts';
import type { PendingRowProperties } from './PendingRow.tsx';

type PendingCategoryProperties = Readonly<Pick<PendingRowProperties, 'payment' | 'context'>>;

export function PendingCategory({ payment, context }: PendingCategoryProperties) {
  return (
    <td className={styles['cCat']} data-category-cell>
      {payment.categoryId === SPLIT_CATEGORY_ID ? (
        <Muted small>Split</Muted>
      ) : (
        <LazyCategorySelect
          label={`Category for pending ${payment.payee}`}
          value={toChoice(payment.categoryId, payment.transferAccountId)}
          groups={context.groups}
          categories={context.categories}
          accounts={context.accounts}
          transferAccounts={transferTargets(context.accounts, payment.accountId)}
          onChange={(choice) => {
            context.actions.categorisePending(payment, fromChoice(choice));
          }}
        />
      )}
    </td>
  );
}
