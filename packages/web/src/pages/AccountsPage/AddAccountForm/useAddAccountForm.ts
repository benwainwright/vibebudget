import { useState, type SubmitEvent } from 'react';
import { requirePresent, type AccountType } from '@budget/core';
import type { AddAccountFormProperties } from './AddAccountForm.tsx';
import { useWithdrawalsFrom } from '#src/pages/AccountsPage/useWithdrawalsFrom.ts';
import { useCreateAccount } from './useCreateAccount.ts';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { ENTER_AMOUNT, ENTER_NAME } from '#src/lib/problem-texts.ts';

export function useAddAccountForm({ onDone, preset }: AddAccountFormProperties) {
  const [name, setName] = useState(preset?.name ?? '');
  const [type, setType] = useState<AccountType>(preset?.type ?? 'current');
  const [balance, setBalance] = useState('');
  const [onBudget, setOnBudget] = useState(true);
  const { withdrawals, saving } = useWithdrawalsFrom({ type, onBudget }, null);
  const create = useCreateAccount();
  const startingBalance = parseMoneyInput(balance);
  const { problems, show, isRight } = useProblems({
    name: name.trim() === '' ? ENTER_NAME : undefined,
    balance: startingBalance === null ? ENTER_AMOUNT : undefined,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    create.mutate({ name, type, startingBalance: requirePresent(startingBalance), onBudget, withdrawalsFrom: saving });
    onDone();
  };
  return { name, setName, type, setType, balance, setBalance, onBudget, setOnBudget, withdrawals, problems, show, submit };
}
