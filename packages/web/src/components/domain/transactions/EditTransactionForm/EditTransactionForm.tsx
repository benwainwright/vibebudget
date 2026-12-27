import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { TagsField } from './TagsField.tsx';
import { NoteField } from './NoteField.tsx';
import { EditCategory } from './EditCategory.tsx';
import { DirectionAndAmount } from './DirectionAndAmount.tsx';
import { EditDate } from './EditDate.tsx';
import { EditPayee } from './EditPayee.tsx';
import { type Transaction, type Account, type Category } from '@budget/core';

import { Button, Flex } from 'antd';
import { TextField } from '#src/components/core/TextField.tsx';

import { AmountNote } from './AmountNote.tsx';

import { useEditTransactionForm } from './useEditTransactionForm.ts';

export interface EditTransactionFormProperties {
  readonly transaction: Transaction;
  readonly accounts: Account[];
  readonly categories: Category[];
  readonly onSplit: () => void;
  readonly onDelete: () => void;
  readonly onDone: () => void;
}

export function EditTransactionForm({
  transaction,
  accounts,
  categories,
  onSplit,
  onDelete,
  onDone,
}: EditTransactionFormProperties) {
  const { submit, ...form } = useEditTransactionForm({ transaction, accounts, onDone });
  return (
    <form onSubmit={submit} aria-label="Edit transaction">
      <Flex vertical gap={16}>
        <DirectionAndAmount {...form} />
        <AmountNote {...form} />
        <EditPayee {...form} />
        <EditCategory
          {...form}
          onSplit={onSplit}
          transaction={transaction}
          categories={categories}
          accounts={accounts}
        />
        <EditDate {...form} />
        <TextField label="Memo" optional value={form.memo} onChange={form.setMemo} />
        <NoteField {...form} />
        <TagsField {...form} />
        <FormButtons
          save="Save"
          onCancel={onDone}
          extra={
            <Button danger onClick={onDelete}>
              Delete
            </Button>
          }
        />
      </Flex>
    </form>
  );
}
