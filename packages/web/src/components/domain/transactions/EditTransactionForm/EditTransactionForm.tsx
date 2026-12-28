import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { TagsField } from '#src/components/domain/transactions/TagsField/TagsField.tsx';
import { NoteField } from '#src/components/domain/transactions/EditTransactionForm/NoteField.tsx';
import { EditCategory } from './EditCategory.tsx';
import { DirectionAndAmount } from './DirectionAndAmount.tsx';
import { EditButtons } from './EditButtons.tsx';
import { EditDate } from './EditDate.tsx';
import { EditPayee } from './EditPayee.tsx';
import { type Transaction, type Account, type Category } from '@budget/core';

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

export function EditTransactionForm({ transaction, accounts, categories, onSplit, onDelete, onDone }: EditTransactionFormProperties) {
  const { submit, ...form } = useEditTransactionForm({ transaction, accounts, onDone });
  return (
    <PanelForm onSubmit={submit} aria-label="Edit transaction" buttons={<EditButtons {...form} onDelete={onDelete} onDone={onDone} />}>
      <DirectionAndAmount {...form} />
      <AmountNote {...form} />
      <EditPayee {...form} />
      <EditCategory {...form} onSplit={onSplit} transaction={transaction} categories={categories} accounts={accounts} />
      <EditDate {...form} />
      <TextField label="Memo" optional value={form.memo} onChange={form.setMemo} />
      <NoteField value={form.note} onChange={form.setNote} />
      <TagsField value={form.tags} onChange={form.setTags} />
    </PanelForm>
  );
}
