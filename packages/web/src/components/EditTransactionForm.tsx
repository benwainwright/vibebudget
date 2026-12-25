import {
  MAX_TAGS,
  normaliseTag,
  SPLIT_CATEGORY_ID,
  toDecimalString,
  TRANSFER_CATEGORY_ID,
  isPending,
  withShownPayee,
  type Account,
  type Category,
  type CategoryGroup,
  type Transaction,
} from '@budget/core';
import { Button, Flex, Input, Segmented, Select } from 'antd';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { adjustBalance, updateRecent, updateTransactions } from '../cache.ts';
import { parseMoneyInput } from '../format.ts';
import { splitNames } from '../labels.ts';
import { notifyError } from '../notify.ts';
import { useOptimistic, useTags } from '../queries.ts';
import { CategorySelect, fromChoice, toChoice } from './CategorySelect.tsx';
import { PayeeField } from './PayeeField.tsx';
import { Field, Muted, TextField } from '../ui.tsx';

export interface TransactionChanges {
  date: string;
  /** Left out for a transfer, whose payee can't be changed. */
  payee?: string;
  memo: string;
  note: string;
  tags: string[];
  amount: number;
  /** The category, and the other account of a transfer. Left out when they're unchanged, as sending one makes it your own choice. */
  categoryId?: string | null;
  transferAccountId?: string | null;
}

/** Tags as they're saved: tidied, without blanks or repeats. */
export const tidyTags = (tags: string[]) => [...new Set(tags.map(normaliseTag).filter(Boolean))];

/** Changes a transaction's date, payee, amount, category, memo, note and tags. */
export function EditTransactionForm({
  transaction,
  accounts,
  groups,
  categories,
  onSplit,
  onDone,
}: {
  transaction: Transaction;
  accounts: Account[];
  groups: CategoryGroup[];
  categories: Category[];
  /** Opens the split editor in place of this. */
  onSplit: () => void;
  onDone: () => void;
}) {
  const [date, setDate] = useState(transaction.date);
  const [payee, setPayee] = useState(transaction.payee);
  const [memo, setMemo] = useState(transaction.memo);
  const [note, setNote] = useState(transaction.note);
  const [tags, setTags] = useState(transaction.tags);
  const known = useTags();
  const [direction, setDirection] = useState<'outflow' | 'inflow'>(transaction.amount < 0 ? 'outflow' : 'inflow');
  const [amount, setAmount] = useState(toDecimalString(Math.abs(transaction.amount)));
  const split = transaction.categoryId === SPLIT_CATEGORY_ID;
  const transfer = transaction.categoryId === TRANSFER_CATEGORY_ID;
  const other = transaction.transferAccountId ? accounts.find((account) => account.id === transaction.transferAccountId) : undefined;
  const before = toChoice(transaction.categoryId, transaction.transferAccountId);
  const [choice, setChoice] = useState(before);
  const save = useOptimistic({
    mutationFn: (changes: TransactionChanges) =>
      unwrap(client.transactions[':id'].$patch({ param: { id: transaction.id }, json: changes })),
    // A transfer's other side follows, in another account.
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring'], ['tags'], ['dashboard']],
    update: (queryClient, changes) => {
      const change = (row: Transaction) => (row.id === transaction.id ? withShownPayee({ ...row, ...changes }) : row);
      updateTransactions(queryClient, change);
      updateRecent(queryClient, (item) => (isPending(item) ? item : change(item)));
      adjustBalance(queryClient, transaction.accountId, changes.amount - transaction.amount);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseMoneyInput(amount);
    if (parsed === null || parsed === 0) {
      notifyError(new Error('Enter an amount, like 12.50'));
      return;
    }
    const signed = direction === 'outflow' ? -Math.abs(parsed) : Math.abs(parsed);
    const chosen = choice === before ? null : fromChoice(choice);
    save.mutate({
      date,
      // A transfer's payee is fixed, whether it was one or becomes one now.
      ...(transfer || chosen?.categoryId === TRANSFER_CATEGORY_ID ? {} : { payee: payee.trim() }),
      memo: memo.trim(),
      note: note.trim(),
      tags: tidyTags(tags),
      amount: signed,
      ...chosen,
    });
    onDone();
  };

  return (
    <form onSubmit={submit} aria-label="Edit transaction">
      <Flex vertical gap={16}>
        <Flex gap={12} align="flex-start">
          <TextField label="Date" type="date" value={date} onChange={setDate} required style={{ flex: 1 }} />
          {transfer ? (
            <TextField label="Payee" value={payee} onChange={setPayee} disabled style={{ flex: 1 }} />
          ) : (
            <PayeeField label="Payee" value={payee} onChange={setPayee} style={{ flex: 1 }} />
          )}
        </Flex>
        <Flex gap={12} align="flex-end">
          <Segmented
            aria-label="Direction"
            value={direction}
            disabled={split}
            onChange={(value) => {
              setDirection(value as 'outflow' | 'inflow');
            }}
            options={[
              { value: 'outflow', label: 'Outflow' },
              { value: 'inflow', label: 'Inflow' },
            ]}
          />
          <TextField label="Amount" value={amount} disabled={split} onChange={setAmount} width={140} />
        </Flex>
        {split && <Muted small>Undo the split to change the amount, so the parts still add up.</Muted>}
        {other && (
          <Muted small>Money moved between accounts: its other side in {other.name} changes to match, unless it came from the bank.</Muted>
        )}
        {split ? (
          <Field label="Category">
            {(id) => (
              <Button id={id} style={{ height: 'auto', whiteSpace: 'normal', textAlign: 'left' }} onClick={onSplit}>
                Split: {splitNames(transaction.splits, categories, accounts)}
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
        )}
        <TextField label="Memo" value={memo} onChange={setMemo} />
        <Field label="Note">
          {(id) => (
            <Input.TextArea
              id={id}
              placeholder="Anything you want to remember about this"
              autoSize={{ minRows: 2 }}
              maxLength={2000}
              value={note}
              onChange={(event) => {
                setNote(event.currentTarget.value);
              }}
            />
          )}
        </Field>
        <Field label="Tags" description="Press Enter or comma after each tag. Find tagged transactions with the Tag filter.">
          {(id) => (
            <Select
              id={id}
              mode="tags"
              tokenSeparators={[',']}
              placeholder="holiday, work expenses"
              options={(known.data ?? []).map((item) => ({ value: item.tag, label: item.tag }))}
              value={tags}
              onChange={(value: string[]) => {
                setTags(tidyTags(value));
              }}
              maxCount={MAX_TAGS}
              allowClear
            />
          )}
        </Field>
        <Flex justify="end">
          <Button type="primary" htmlType="submit">
            Save
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
