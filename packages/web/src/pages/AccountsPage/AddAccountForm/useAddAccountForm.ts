import { useState, type SubmitEvent } from 'react';
import { required, type AccountType } from '@budget/core';
import type { AddAccountFormProperties } from './AddAccountForm.tsx';
import { useCreateAccount } from './useCreateAccount.ts';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { ENTER_AMOUNT, GIVE_A_NAME } from '#src/lib/problem-texts.ts';

export function useAddAccountForm({ onDone, preset }: AddAccountFormProperties) {
  const [name, setName] = useState(preset?.name ?? '');
  const [type, setType] = useState<AccountType>(preset?.type ?? 'current');
  const [balance, setBalance] = useState('0.00');
  const [onBudget, setOnBudget] = useState(true);
  const create = useCreateAccount();
  const startingBalance = parseMoneyInput(balance);
  const { problems, show, isRight } = useProblems({
    name: name.trim() === '' ? GIVE_A_NAME : undefined,
    balance: startingBalance === null ? ENTER_AMOUNT : undefined,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    create.mutate({ name, type, startingBalance: required(startingBalance), onBudget });
    onDone();
  };
  return {
    name,
    setName,
    type,
    setType,
    balance,
    setBalance,
    onBudget,
    setOnBudget,
    problems,
    show,
    submit,
  };
}
