import { useState, type SubmitEvent } from 'react';
import { useTags } from '../../queries/use-queries.ts';
import { toDecimalString, SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Transaction, withShownPayee, isPending } from '@budget/core';
import { toChoice, fromChoice } from '../CategorySelect/category-options.tsx';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { type TransactionChanges, type EditTransactionFormProperties } from './EditTransactionForm.tsx';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateTransactions } from '../../cache/transaction-lists.ts';
import { updateRecent } from '../../cache/home-lists.ts';
import { adjustBalance } from '../../cache/lists.ts';
import { parseMoneyInput } from '../../lib/money-input.ts';
import { notifyError } from '../../notify/notify.ts';
import { tidyTags } from './tidy-tags.ts';

export function useEditTransactionForm({
  transaction,
  accounts,
  onDone,
}: Pick<EditTransactionFormProperties, 'transaction' | 'accounts' | 'onDone'>) {
  const [date, setDate] = useState(transaction.date);
  const [payee, setPayee] = useState(transaction.payee);
  const [memo, setMemo] = useState(transaction.memo);
  const [note, setNote] = useState(transaction.note);
  const [tags, setTags] = useState(transaction.tags);
  const known = useTags();
  const [direction, setDirection] = useState<'outflow' | 'inflow'>(transaction.amount < 0 ? 'outflow' : 'inflow');
  const [amount, setAmount] = useState(toDecimalString(Math.abs(transaction.amount)));
  const isSplit = transaction.categoryId === SPLIT_CATEGORY_ID;
  const isTransfer = transaction.categoryId === TRANSFER_CATEGORY_ID;
  const other = transaction.transferAccountId ? accounts.find((account) => account.id === transaction.transferAccountId) : undefined;
  const before = toChoice(transaction.categoryId, transaction.transferAccountId);
  const [choice, setChoice] = useState(before);
  const save = useOptimistic({
    mutationFn: (changes: TransactionChanges) =>
      unwrap(client.transactions[':id'].$patch({ param: { id: transaction.id }, json: changes })),
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring'], ['tags'], ['dashboard']],
    update: (queryClient, changes) => {
      const change = (row: Transaction) => (row.id === transaction.id ? withShownPayee({ ...row, ...changes }) : row);
      updateTransactions(queryClient, change);
      updateRecent(queryClient, (item) => (isPending(item) ? item : change(item)));
      adjustBalance({ queryClient, accountId: transaction.accountId, delta: changes.amount - transaction.amount });
    },
  });
  const submit = (event: SubmitEvent) => {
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
      ...(!(isTransfer || chosen?.categoryId === TRANSFER_CATEGORY_ID) && { payee: payee.trim() }),
      memo: memo.trim(),
      note: note.trim(),
      tags: tidyTags(tags),
      amount: signed,
      ...chosen,
    });
    onDone();
  };
  return {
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
  };
}
