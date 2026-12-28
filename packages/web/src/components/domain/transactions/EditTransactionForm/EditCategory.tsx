import { Field } from '#src/components/core/Field.tsx';
import { splitNames } from '#src/lib/labels.ts';
import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';
import { PickerButton } from '#src/components/domain/categories/CategoryPicker/PickerButton.tsx';
import { SplitItButton } from '#src/components/domain/transactions/SplitItButton.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';
import type { EditTransactionFormProperties } from './EditTransactionForm.tsx';

type EditCategoryProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'isSplit' | 'choice' | 'setChoice'> &
    Pick<EditTransactionFormProperties, 'onSplit' | 'transaction' | 'categories' | 'accounts'>
>;

export function EditCategory({ isSplit, choice, setChoice, onSplit, transaction, categories, accounts }: EditCategoryProperties) {
  return isSplit ? (
    <Field label="Category">
      {(control) => (
        <PickerButton control={control} onOpen={onSplit}>
          Split: {splitNames({ splits: transaction.splits, categories, accounts })}
        </PickerButton>
      )}
    </Field>
  ) : (
    <>
      <CategorySelect
        label="Category"
        value={choice}
        transferAccounts={accounts.filter((account) => account.id !== transaction.accountId && !account.closed)}
        onChange={setChoice}
        onSplit={onSplit}
      />
      <SplitItButton onClick={onSplit} />
    </>
  );
}
