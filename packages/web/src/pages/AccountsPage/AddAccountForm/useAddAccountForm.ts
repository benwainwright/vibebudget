import { useState, type SubmitEvent } from 'react';
import { type AccountType, type Account } from '@budget/core';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { type NewAccount, type AddAccountFormProperties } from './AddAccountForm.tsx';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { temporaryId } from '../../../cache/temporary-id.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { notifyError } from '../../../notify/notify.ts';

export function useAddAccountForm({ onDone, preset }: AddAccountFormProperties) {
  const [name, setName] = useState(preset?.name ?? '');
  const [type, setType] = useState<AccountType>(preset?.type ?? 'current');
  const [balance, setBalance] = useState('0.00');
  const [onBudget, setOnBudget] = useState(true);
  const create = useOptimistic({
    mutationFn: (input: NewAccount) => unwrap(client.accounts.$post({ json: input })),
    affects: [['accounts'], ['budget'], ['transactions']],
    update: (queryClient, { startingBalance, ...input }) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) => [
          ...accounts,
          {
            id: temporaryId(),
            ...input,
            closed: false,
            hidden: false,
            currency: 'GBP',
            balance: startingBalance,
            bankBalance: null,
            lastSyncedAt: null,
            bank: null,
            pot: null,
          },
        ],
      });
    },
  });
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
