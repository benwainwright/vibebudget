import { type Transaction, SPLIT_CATEGORY_ID } from '@budget/core';
import type { RowContext } from '../row-context.ts';
import { Input } from 'antd';
import { splitNames } from '../../../lib/labels.ts';
import { LazyCategorySelect } from '../../LazyCategorySelect/LazyCategorySelect.tsx';
import { toChoice, fromChoice } from '../../CategorySelect/category-options.tsx';
import { transferTargets } from '../transfer-targets.ts';

interface CategoryCellProperties {
  readonly transaction: Transaction;
  readonly context: RowContext;
}

export function CategoryCell({ transaction, context }: CategoryCellProperties) {
  const openSplit = () => {
    context.onDialog({ kind: 'split', transaction });
  };
  return (
    <td className="c-cat">
      {transaction.categoryId === SPLIT_CATEGORY_ID ? (
        <Input
          aria-label={`Category for ${transaction.payee}`}
          value={`Split: ${splitNames({ splits: transaction.splits, categories: context.categories, accounts: context.accounts })}`}
          readOnly
          size="small"
          style={{ cursor: 'pointer' }}
          onFocus={openSplit}
        />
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
