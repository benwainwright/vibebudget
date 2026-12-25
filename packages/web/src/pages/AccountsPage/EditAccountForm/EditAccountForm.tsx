import { type AccountType, type Account, ACCOUNT_TYPES, valueFor } from '@budget/core';
import { useState, type FormEvent } from 'react';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { Flex, Button } from 'antd';
import { TextField } from '../../../components/TextField/TextField.tsx';
import { SelectField } from '../../../components/SelectField/SelectField.tsx';
import { TYPE_LABELS } from '../account-types.ts';
import { SwitchField } from '../../../components/SwitchField/SwitchField.tsx';

interface AccountChanges {
  name: string;
  type: AccountType;
  onBudget: boolean;
  closed: boolean;
}

export function EditAccountForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const [name, setName] = useState(account.name);
  const [type, setType] = useState<AccountType>(account.type);
  const [onBudget, setOnBudget] = useState(account.onBudget);
  const [closed, setClosed] = useState(account.closed);
  const save = useOptimistic({
    mutationFn: (changes: AccountChanges) => unwrap(client.accounts[':id'].$patch({ param: { id: account.id }, json: changes })),
    affects: [['accounts'], ['budget']],
    update: (queryClient, changes) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) => accounts.map((item) => (item.id === account.id ? { ...item, ...changes } : item)),
      });
    },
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
          options={ACCOUNT_TYPES.map((value) => ({ value, label: valueFor(TYPE_LABELS, value) }))}
          value={type}
          onChange={(value) => {
            setType(value as AccountType);
          }}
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
