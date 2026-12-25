import { useState, type SubmitEvent } from 'react';
import type { AccountType } from '@budget/core';
import type { AddAccountFormProperties } from './AddAccountForm.tsx';
import { useCreateAccount } from './useCreateAccount.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { notifyError } from '../../../notify/notify.ts';

export function useAddAccountForm({ onDone, preset }: AddAccountFormProperties) {
  const [name, setName] = useState(preset?.name ?? '');
  const [type, setType] = useState<AccountType>(preset?.type ?? 'current');
  const [balance, setBalance] = useState('0.00');
  const [onBudget, setOnBudget] = useState(true);
  const create = useCreateAccount();
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const startingBalance = parseMoneyInput(balance);
    if (startingBalance === null) {
      notifyError(new Error('Enter the balance as a number, like 1250.00'));
      return;
    }
    create.mutate({ name, type, startingBalance, onBudget });
    onDone();
  };
  return { name, setName, type, setType, balance, setBalance, onBudget, setOnBudget, submit };
}
