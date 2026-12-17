import { ACCOUNT_TYPES, type Account, type AccountType } from '@budget/core';
import { Button, Flex, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../../api.ts';
import { parseMoneyInput } from '../../format.ts';
import { notifyError, notifySuccess } from '../../notify.ts';
import { tempId, updateList } from '../../cache.ts';
import { useOptimistic } from '../../queries.ts';
import { SelectField, SwitchField, TextField } from '../../ui.tsx';

export const TYPE_LABELS: Record<AccountType, string> = {
  current: 'Current account',
  savings: 'Savings',
  credit: 'Credit card',
  cash: 'Cash',
};

interface NewAccount {
  name: string;
  type: AccountType;
  startingBalance: number;
  onBudget: boolean;
}

export function AddAccountForm({ onDone, preset }: { onDone: () => void; preset?: { name: string; type: AccountType } }) {
  const [name, setName] = useState(preset?.name ?? '');
  const [type, setType] = useState<AccountType>(preset?.type ?? 'current');
  const [balance, setBalance] = useState('0.00');
  const [onBudget, setOnBudget] = useState(true);
  const create = useOptimistic({
    mutationFn: (input: NewAccount) => unwrap(client.accounts.$post({ json: input })),
    affects: [['accounts'], ['budget'], ['transactions']],
    update: (queryClient, { startingBalance, ...input }) =>
      updateList<Account>(queryClient, ['accounts'], (accounts) => [
        ...accounts,
        {
          id: tempId(),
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
      ]),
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
          options={ACCOUNT_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))}
          value={type}
          onChange={(value) => setType(value as AccountType)}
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

interface AccountChanges {
  name: string;
  type: AccountType;
  onBudget: boolean;
  closed: boolean;
}

/** Renames an account, changes its type, or takes it in or out of the budget, or closes it. */
export function EditAccountForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const [name, setName] = useState(account.name);
  const [type, setType] = useState<AccountType>(account.type);
  const [onBudget, setOnBudget] = useState(account.onBudget);
  const [closed, setClosed] = useState(account.closed);
  const save = useOptimistic({
    mutationFn: (changes: AccountChanges) => unwrap(client.accounts[':id'].$patch({ param: { id: account.id }, json: changes })),
    // Taking an account in or out of the budget changes Ready to Assign.
    affects: [['accounts'], ['budget']],
    update: (queryClient, changes) =>
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((item) => (item.id === account.id ? { ...item, ...changes } : item)),
      ),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() === '') return;
    save.mutate({ name: name.trim(), type, onBudget, closed });
    onDone();
  };
  return (
    <form onSubmit={submit} aria-label="Edit account">
      <Flex vertical gap={16}>
        <TextField label="Account name" value={name} onChange={setName} required />
        <SelectField
          label="Type"
          options={ACCOUNT_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))}
          value={type}
          onChange={(value) => setType(value as AccountType)}
        />
        <SwitchField
          label="Include in budget"
          description="Turn off for tracking accounts such as pensions or investments. Its money then leaves Ready to Assign."
          checked={onBudget}
          onChange={setOnBudget}
        />
        <SwitchField
          label="Closed"
          description="A closed account stops syncing and leaves the sidebar. Its transactions stay."
          checked={closed}
          onChange={setClosed}
        />
        <Button type="primary" htmlType="submit">
          Save
        </Button>
      </Flex>
    </form>
  );
}

export function CombineForm({ account, older, onDone }: { account: Account; older: Account[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<string | null>(older.length === 1 ? (older[0] as Account).id : null);
  const combine = useMutation({
    mutationFn: (toAccountId: string) =>
      unwrap(client.accounts[':id']['move-link'].$post({ param: { id: account.id }, json: { toAccountId } })),
    onSuccess: async (result) => {
      notifySuccess(
        `${result.account.name} is linked to ${(account.bank as NonNullable<Account['bank']>).institutionName}` +
          (result.imported > 0 ? `, with ${result.imported} new transaction${result.imported === 1 ? '' : 's'}` : ''),
      );
      onDone();
      await queryClient.invalidateQueries();
    },
    onError: notifyError,
  });
  return (
    <Flex vertical gap={16}>
      <Typography.Text>
        Use this bank link for an account you already have, such as one you imported. That account keeps its history and syncs on from where
        it left off. {account.name} and the transactions it just brought in are deleted, so nothing is counted twice.
      </Typography.Text>
      <SelectField
        label="Account to keep"
        options={older.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
        value={target}
        onChange={setTarget}
      />
      <Flex justify="end" gap={8}>
        <Button onClick={onDone}>Cancel</Button>
        <Button type="primary" disabled={target === null} loading={combine.isPending} onClick={() => combine.mutate(target as string)}>
          Combine
        </Button>
      </Flex>
    </Flex>
  );
}
