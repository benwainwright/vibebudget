import { useState } from 'react';
import { toDecimalString, toIsoDate, type Minor, type Transaction } from '@budget/core';
import { useSearchParams } from 'react-router';
import { defaultAccount } from '../default-account.ts';
import { type Part, type Properties } from './HandEntryForm.tsx';
import { money } from '../../../lib/format.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { HAND_ENTRY_AFFECTS } from '../hand-entry-affects.ts';
import { notifySuccess } from '../../../notify/notify.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';

const positive = (text: string): Minor | null => {
  const amount = parseMoneyInput(text);
  return amount !== null && amount > 0 ? amount : null;
};

export function useHandEntryForm({ accounts, pairing, onDone }: Properties) {
  const typed = pairing?.typed;
  const [direction, setDirection] = useState<'out' | 'in'>(typed && typed.amount > 0 ? 'in' : 'out');
  const [amount, setAmount] = useState(typed ? toDecimalString(Math.abs(pairing.bank.amount)) : '');
  const [payee, setPayee] = useState(typed?.payee ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [parameters] = useSearchParams();
  const [accountId, setAccountId] = useState<string | null>(
    accounts.find((account) => account.id === parameters.get('account'))?.id ?? defaultAccount(accounts)?.id ?? null,
  );
  const [note, setNote] = useState('');
  const [parts, setParts] = useState<Part[]>(
    typed?.splits.map((split) => ({ categoryId: split.categoryId, amount: toDecimalString(Math.abs(split.amount)), payee: split.payee })) ??
      [],
  );
  const [tried, setTried] = useState(false);
  const sign = direction === 'out' ? -1 : 1;
  const isSplitting = parts.length > 0;
  const total = positive(amount);
  const partAmounts = parts.map((part) => positive(part.amount));
  const split = partAmounts.reduce<number>((sum, part) => sum + (part ?? 0), 0);
  const left = (total ?? 0) - split;
  const problems = {
    amount: total === null ? 'Enter how much it was' : undefined,
    payee: payee.trim() === '' ? 'Who was it paid to?' : undefined,
    category: !isSplitting && categoryId === null ? 'Choose a category' : undefined,
    parts: parts.map((part, index) => ({
      category: part.categoryId === null ? 'Choose a category' : undefined,
      amount: partAmounts.at(index) === null ? 'Enter how much' : undefined,
    })),
    left:
      isSplitting && total !== null && left !== 0 ? (left > 0 ? `${money(left)} still to split` : `${money(-left)} too much`) : undefined,
    account: accountId === null ? 'Choose an account' : undefined,
  };
  const isValid =
    !problems.amount &&
    !problems.payee &&
    !problems.category &&
    !problems.left &&
    !problems.account &&
    problems.parts.every((part) => !part.category && !part.amount);
  const add = useOptimistic({
    mutationFn: () =>
      unwrap(
        client.transactions['by-hand'].$post({
          json: {
            accountId: accountId as string,
            date,
            amount: sign * (total as Minor),
            payee: payee.trim(),
            note: note.trim(),
            categoryId: isSplitting ? null : categoryId,
            splits: parts.map((part, index) => ({
              categoryId: part.categoryId as string,
              amount: sign * (partAmounts.at(index) as Minor),
              payee: part.payee.trim(),
            })),
          },
        }),
      ),
    affects: HAND_ENTRY_AFFECTS,
    update: () => undefined,
  });
  const pair = useOptimistic({
    mutationFn: () =>
      unwrap(
        client.transactions[':id'].pair.$post({
          param: { id: (typed as Transaction).id },
          json: {
            bankTransactionId: (pairing as NonNullable<Properties['pairing']>).bank.id,
            splits: parts.map((part, index) => ({
              categoryId: part.categoryId as string,
              amount: sign * (partAmounts.at(index) as Minor),
              payee: part.payee.trim(),
            })),
          },
        }),
      ),
    affects: HAND_ENTRY_AFFECTS,
    update: () => undefined,
  });
  const isSaving = add.isPending || pair.isPending;
  const submit = async () => {
    setTried(true);
    if (!isValid) return;
    if (pairing) {
      await pair.mutateAsync(undefined);
      notifySuccess('Paired with the bank’s transaction');
    } else {
      const saved = await add.mutateAsync(undefined);
      notifySuccess(
        saved.pendingImportId
          ? 'Added, and paired with a payment the bank hasn’t settled yet. It counts once the payment settles.'
          : saved.awaitingBank
            ? 'Added. It waits on the home page until the bank’s transaction pairs with it.'
            : saved.source === 'bank'
              ? 'Added, and paired with the bank’s transaction'
              : 'Added',
      );
    }
    onDone();
  };
  const show = (problem: string | undefined) => (tried ? problem : undefined);
  const changePart = (index: number, change: Partial<Part>) => {
    setParts(parts.map((part, at) => (at === index ? { ...part, ...change } : part)));
  };
  return {
    direction,
    setDirection,
    amount,
    setAmount,
    payee,
    setPayee,
    categoryId,
    setCategoryId,
    date,
    setDate,
    accountId,
    setAccountId,
    note,
    setNote,
    parts,
    setParts,
    isSplitting,
    total,
    left,
    problems,
    isSaving,
    submit,
    show,
    changePart,
  };
}
