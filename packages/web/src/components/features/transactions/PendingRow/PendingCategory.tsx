import { SPLIT_CATEGORY_ID } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import { LazyCategorySelect } from '#src/components/domain/categories/LazyCategorySelect/LazyCategorySelect.tsx';
import {
  toChoice,
  fromChoice,
} from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { transferTargets } from '#src/components/domain/transactions/TransactionRow/transfer-targets.ts';
import type { PendingRowProperties } from './PendingRow.tsx';

type PendingCategoryProperties = Readonly<Pick<PendingRowProperties, 'payment' | 'context'>>;

export function PendingCategory({ payment, context }: PendingCategoryProperties) {
  return payment.categoryId === SPLIT_CATEGORY_ID ? (
    <Muted small>Split</Muted>
  ) : (
    <LazyCategorySelect
      label={`Category for pending ${payment.payee}`}
      value={toChoice(payment.categoryId, payment.transferAccountId)}
      categories={context.categories}
      accounts={context.accounts}
      transferAccounts={transferTargets(context.accounts, payment.accountId)}
      onChange={(choice) => {
        context.actions.categorisePending(payment, fromChoice(choice));
      }}
    />
  );
}
