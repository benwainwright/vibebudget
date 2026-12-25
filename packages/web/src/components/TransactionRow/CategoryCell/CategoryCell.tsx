import styles from '../../TransactionTable/TransactionTable.module.css';
import { type Transaction, SPLIT_CATEGORY_ID } from '@budget/core';
import type { RowContext } from '../row-context.ts';
import { SplitCell } from './SplitCell.tsx';
import { LazyCategorySelect } from '../../LazyCategorySelect/LazyCategorySelect.tsx';
import { toChoice, fromChoice } from '../../CategorySelect/category-options.tsx';
import { transferTargets } from '../transfer-targets.ts';

export interface CategoryCellProperties {
  readonly transaction: Transaction;
  readonly context: RowContext;
}

export function CategoryCell({ transaction, context }: CategoryCellProperties) {
  const openSplit = () => {
    context.onDialog({ kind: 'split', transaction });
  };
  return (
    <td className={styles['cCat']}>
      {transaction.categoryId === SPLIT_CATEGORY_ID ? (
        <SplitCell transaction={transaction} context={context} onOpen={openSplit} />
      ) : (
        <LazyCategorySelect
          label={`Category for ${transaction.payee}`}
          value={toChoice(transaction.categoryId, transaction.transferAccountId)}
          groups={context.groups}
          categories={context.categories}
          accounts={context.accounts}
          transferAccounts={transferTargets(context.accounts, transaction.accountId)}
          onChange={(choice) => {
            context.actions.categorise(transaction.id, fromChoice(choice));
          }}
          onSplit={openSplit}
        />
      )}
    </td>
  );
}
