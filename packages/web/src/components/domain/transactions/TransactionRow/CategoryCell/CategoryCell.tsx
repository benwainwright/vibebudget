import { type Transaction, SPLIT_CATEGORY_ID } from '@budget/core';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { SplitCell } from './SplitCell.tsx';
import { LazyCategorySelect } from '#src/components/domain/categories/LazyCategorySelect/LazyCategorySelect.tsx';
import {
  toChoice,
  fromChoice,
} from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { transferTargets } from '#src/components/domain/transactions/TransactionRow/transfer-targets.ts';

export interface CategoryCellProperties {
  readonly transaction: Transaction;
  readonly context: RowContext;
}

export function CategoryCell({ transaction, context }: CategoryCellProperties) {
  const openSplit = () => {
    context.onDialog({ kind: 'split', transaction });
  };
  return transaction.categoryId === SPLIT_CATEGORY_ID ? (
    <SplitCell transaction={transaction} context={context} onOpen={openSplit} />
  ) : (
    <LazyCategorySelect
      label={`Category for ${transaction.payee}`}
      value={toChoice(transaction.categoryId, transaction.transferAccountId)}
      categories={context.categories}
      accounts={context.accounts}
      transferAccounts={transferTargets(context.accounts, transaction.accountId)}
      onChange={(choice) => {
        context.actions.categorise(transaction.id, fromChoice(choice));
      }}
      onSplit={openSplit}
    />
  );
}
