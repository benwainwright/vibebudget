import { TagsField } from './TagsField/TagsField.tsx';
import { NoteField } from './NoteField/NoteField.tsx';
import { EditCategory } from './EditCategory/EditCategory.tsx';
import { DirectionAndAmount } from './DirectionAndAmount/DirectionAndAmount.tsx';
import { DateAndPayee } from './DateAndPayee/DateAndPayee.tsx';
import { type Transaction, type Account, type CategoryGroup, type Category } from '@budget/core';

import { Flex, Button } from 'antd';
import { TextField } from '../TextField/TextField.tsx';

import { Muted } from '../Muted/Muted.tsx';

import { useEditTransactionForm } from './useEditTransactionForm.ts';

export interface TransactionChanges {
  date: string;
  payee?: string;
  memo: string;
  note: string;
  tags: string[];
  amount: number;
  categoryId?: string | null;
  transferAccountId?: string | null;
}

export interface EditTransactionFormProperties {
  readonly transaction: Transaction;
  readonly accounts: Account[];
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
  readonly onSplit: () => void;
  readonly onDone: () => void;
}

export function EditTransactionForm({ transaction, accounts, groups, categories, onSplit, onDone }: EditTransactionFormProperties) {
  const {
    date,
    setDate,
    payee,
    setPayee,
    memo,
    setMemo,
    note,
    setNote,
    tags,
    setTags,
    known,
    direction,
    setDirection,
    amount,
    setAmount,
    isSplit,
    isTransfer,
    other,
    choice,
    setChoice,
    submit,
  } = useEditTransactionForm({ transaction, accounts, onDone });

  return (
    <form onSubmit={submit} aria-label="Edit transaction">
      <Flex vertical gap={16}>
        <DateAndPayee date={date} setDate={setDate} isTransfer={isTransfer} payee={payee} setPayee={setPayee} />
        <DirectionAndAmount direction={direction} isSplit={isSplit} setDirection={setDirection} amount={amount} setAmount={setAmount} />
        {isSplit && <Muted small>Undo the split to change the amount, so the parts still add up.</Muted>}
        {other && (
          <Muted small>Money moved between accounts: its other side in {other.name} changes to match, unless it came from the bank.</Muted>
        )}
        <EditCategory
          isSplit={isSplit}
          choice={choice}
          setChoice={setChoice}
          onSplit={onSplit}
          transaction={transaction}
          categories={categories}
          accounts={accounts}
          groups={groups}
        />
        <TextField label="Memo" value={memo} onChange={setMemo} />
        <NoteField note={note} setNote={setNote} />
        <TagsField known={known} tags={tags} setTags={setTags} />
        <Flex justify="end">
          <Button type="primary" htmlType="submit">
            Save
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
