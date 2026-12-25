import { Field } from '#src/components/Field.tsx';
import { Button } from 'antd';
import { splitNames } from '#src/lib/labels.ts';
import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';
import type { EditTransactionFormProperties } from './EditTransactionForm.tsx';

type EditCategoryProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'isSplit' | 'choice' | 'setChoice'> &
    Pick<EditTransactionFormProperties, 'onSplit' | 'transaction' | 'categories' | 'accounts' | 'groups'>
>;

export function EditCategory({ isSplit, choice, setChoice, onSplit, transaction, categories, accounts, groups }: EditCategoryProperties) {
  return isSplit ? (
    <Field label="Category">
      {(id) => (
        <Button id={id} style={{ height: 'auto', whiteSpace: 'normal', textAlign: 'left' }} onClick={onSplit}>
          Split: {splitNames({ splits: transaction.splits, categories, accounts })}
        </Button>
      )}
    </Field>
  ) : (
    <CategorySelect
      label="Category"
      hideLabel={false}
      value={choice}
      groups={groups}
      categories={categories}
      transferAccounts={accounts.filter((account) => account.id !== transaction.accountId && !account.closed)}
      onChange={setChoice}
      onSplit={onSplit}
      offerNone
    />
  );
}
