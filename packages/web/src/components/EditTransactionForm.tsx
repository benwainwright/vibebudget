import {
  MAX_TAGS,
  normaliseTag,
  SPLIT_CATEGORY_ID,
  toDecimalString,
  TRANSFER_CATEGORY_ID,
  type Account,
  type Transaction,
} from '@budget/core';
import { Button, Flex, Input, Segmented, Select } from 'antd';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { adjustBalance, updateTransactions } from '../cache.ts';
import { parseMoneyInput } from '../format.ts';
import { notifyError } from '../notify.ts';
import { useOptimistic, useTags } from '../queries.ts';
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
}

/** Tags as they're saved: tidied, without blanks or repeats. */
export const tidyTags = (tags: string[]) => [...new Set(tags.map(normaliseTag).filter(Boolean))];

/** Changes a transaction's date, payee, amount, memo, note and tags. Its category is changed in the list. */
export function EditTransactionForm({
  transaction,
  accounts,
  onDone,
}: {
  transaction: Transaction;
  accounts: Account[];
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
  const save = useOptimistic({
    mutationFn: (changes: TransactionChanges) =>
      unwrap(client.transactions[':id'].$patch({ param: { id: transaction.id }, json: changes })),
    // A transfer's other side follows, in another account.
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring'], ['tags']],
    update: (queryClient, changes) => {
      updateTransactions(queryClient, (row) => (row.id === transaction.id ? { ...row, ...changes } : row));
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
    save.mutate({
      date,
      ...(transfer ? {} : { payee: payee.trim() }),
      memo: memo.trim(),
      note: note.trim(),
      tags: tidyTags(tags),
      amount: signed,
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
            onChange={(value) => setDirection(value as 'outflow' | 'inflow')}
            options={[
              { value: 'outflow', label: 'Outflow' },
              { value: 'inflow', label: 'Inflow' },
            ]}
          />
          <TextField label="Amount" value={amount} disabled={split} onChange={setAmount} width={140} />
        </Flex>
        {split && <Muted small>Undo the split to change the amount, so the parts still add up.</Muted>}
        {other && <Muted small>A transfer: its other side in {other.name} changes to match, unless it came from the bank.</Muted>}
        <TextField label="Memo" value={memo} onChange={setMemo} />
        <Field label="Note">
          {(id) => (
            <Input.TextArea
              id={id}
              placeholder="Anything you want to remember about this"
              autoSize={{ minRows: 2 }}
              maxLength={2000}
              value={note}
              onChange={(event) => setNote(event.currentTarget.value)}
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
              onChange={(value: string[]) => setTags(tidyTags(value))}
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
