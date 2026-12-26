import { TagsField } from './TagsField.tsx';
import { NoteField } from './NoteField.tsx';
import { EditCategory } from './EditCategory.tsx';
import { DirectionAndAmount } from './DirectionAndAmount.tsx';
import { EditDate } from './EditDate.tsx';
import { EditPayee } from './EditPayee.tsx';
import { type Transaction, type Account, type CategoryGroup, type Category } from '@budget/core';

import { Flex, Button } from 'antd';
import { TextField } from '#src/components/TextField.tsx';

import { AmountNote } from './AmountNote.tsx';

import { useEditTransactionForm } from './useEditTransactionForm.ts';

export interface EditTransactionFormProperties {
  readonly transaction: Transaction;
  readonly accounts: Account[];
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
  readonly onSplit: () => void;
  readonly onDone: () => void;
}

export function EditTransactionForm({ transaction, accounts, groups, categories, onSplit, onDone }: EditTransactionFormProperties) {
  const { submit, ...form } = useEditTransactionForm({ transaction, accounts, onDone });
  return (
    <form onSubmit={submit} aria-label="Edit transaction">
      <Flex vertical gap={16}>
        <DirectionAndAmount {...form} />
        <AmountNote {...form} />
        <EditPayee {...form} />
        <EditCategory {...form} onSplit={onSplit} transaction={transaction} categories={categories} accounts={accounts} groups={groups} />
        <EditDate {...form} />
        <TextField label="Memo" value={form.memo} onChange={form.setMemo} />
        <NoteField {...form} />
        <TagsField {...form} />
        <Button type="primary" htmlType="submit" size="large" block>
          Save
        </Button>
      </Flex>
    </form>
  );
}
