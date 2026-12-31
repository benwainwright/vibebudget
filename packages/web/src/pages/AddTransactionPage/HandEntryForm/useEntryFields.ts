import { findToday } from '#src/lib/find-today.ts';
import { toDecimalString, type Account } from '@budget/core';
import type { Direction } from '#src/components/domain/transactions/DirectionField.tsx';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { findDefaultAccount } from '#src/pages/AddTransactionPage/default-account.ts';
import { isTransferChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { buildPartOf, type Part } from '#src/components/domain/transactions/SplitParts/parts.ts';
import type { HandEntryFormProperties, Pairing } from './types.ts';

const blankEntry = { direction: 'outflow', amount: '', payee: '' } as const;

const buildPairedEntry = ({ typed, bank }: Pairing) =>
  ({
    direction: typed.amount > 0 ? 'inflow' : 'outflow',
    amount: toDecimalString(Math.abs(bank.amount)),
    payee: typed.payee,
  }) as const;

function useAccountChoice(accounts: readonly Account[]) {
  const [parameters] = useSearchParams();
  const asked = accounts.find((account) => account.id === parameters.get('account'));
  const [accountId, setAccountId] = useState<string | null>((asked ?? findDefaultAccount(accounts))?.id ?? null);
  return { accountId, setAccountId };
}

const withoutTransfer = (choice: string | null) => (isTransferChoice(choice) ? null : choice);

export function useEntryFields({ accounts, pairing }: Pick<HandEntryFormProperties, 'accounts' | 'pairing'>) {
  const start = pairing ? buildPairedEntry(pairing) : blankEntry;
  const [direction, setDirection] = useState<Direction>(start.direction);
  const [amount, setAmount] = useState(start.amount);
  const [payee, setPayee] = useState(start.payee);
  const [choice, setChoice] = useState<string | null>(null);
  const [parts, setParts] = useState<Part[]>(() => pairing?.typed.splits.map((split) => buildPartOf(split)) ?? []);
  const [date, setDate] = useState(findToday);
  const [note, setNote] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const what = { direction, setDirection, amount, setAmount, payee, setPayee };
  const { accountId, setAccountId } = useAccountChoice(accounts);
  const changeAccount = (next: string) => {
    setAccountId(next);
    setChoice(withoutTransfer(choice));
    setParts(parts.map((part) => ({ ...part, choice: withoutTransfer(part.choice) })));
  };
  const extras = { note, setNote, tags, setTags };
  const entered = [direction, amount, payee, choice, parts, accountId, date, note, tags];
  return { ...what, ...extras, entered, accountId, setAccountId: changeAccount, choice, setChoice, parts, setParts, date, setDate };
}
