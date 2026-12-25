import { type AccountType, type Account, ACCOUNT_TYPES, valueFor } from '@budget/core';
import { useState, type FormEvent } from 'react';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { temporaryId } from '../../../cache/temporary-id.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { notifyError } from '../../../notify/notify.ts';
import { Flex, Button } from 'antd';
import { TextField } from '../../../components/TextField/TextField.tsx';
import { SelectField } from '../../../components/SelectField/SelectField.tsx';
import { TYPE_LABELS } from '../account-types.ts';
import { SwitchField } from '../../../components/SwitchField/SwitchField.tsx';

interface NewAccount {
  name: string;
  type: AccountType;
  startingBalance: number;
  onBudget: boolean;
}

export function AddAccountForm({ onDone, preset }: { onDone: () => void; preset?: { name: string; type: AccountType } | undefined }) {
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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const startingBalance = parseMoneyInput(balance);
    if (startingBalance === null) {
      notifyError(new Error('Enter the balance as a number, like 1250.00'));
      return;
    }
    create.mutate({ name, type, startingBalance, onBudget });
    onDone();
  };

  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <TextField label="Account name" value={name} onChange={setName} required />
        <SelectField
          label="Type"
          options={ACCOUNT_TYPES.map((value) => ({ value, label: valueFor(TYPE_LABELS, value) }))}
          value={type}
          onChange={(value) => {
            setType(value as AccountType);
          }}
        />
        <TextField
          label="Current balance"
          description={
            type === 'credit'
              ? 'What you owe on the card now, as a negative amount such as -250.00.'
              : 'Money in this account now. It becomes Ready to Assign.'
          }
          value={balance}
          onChange={setBalance}
        />
        <SwitchField
          label="Include in budget"
          description="Turn off for tracking accounts such as pensions or investments."
          checked={onBudget}
          onChange={setOnBudget}
        />
        <Button type="primary" htmlType="submit">
          Add account
        </Button>
      </Flex>
    </form>
  );
}
