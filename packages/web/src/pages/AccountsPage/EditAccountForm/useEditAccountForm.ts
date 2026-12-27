import { GIVE_A_NAME } from '#src/lib/problem-texts.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { useState, type SubmitEvent } from 'react';
import { type AccountType, type Account } from '@budget/core';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { type AccountChanges, type EditAccountFormProperties } from './EditAccountForm.tsx';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { updateList } from '#src/cache/lists.ts';

export function useEditAccountForm({ account, onDone }: EditAccountFormProperties) {
  const [name, setName] = useState(account.name);
  const [type, setType] = useState<AccountType>(account.type);
  const [onBudget, setOnBudget] = useState(account.onBudget);
  const [closed, setClosed] = useState(account.closed);
  const save = useOptimistic({
    mutationFn: (changes: AccountChanges) =>
      unwrap(client.accounts[':id'].$patch({ param: { id: account.id }, json: changes })),
    affects: [['accounts'], ['budget']],
    update: (queryClient, changes) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) =>
          accounts.map((item) => (item.id === account.id ? { ...item, ...changes } : item)),
      });
    },
  });
  const { problems, show, isRight } = useProblems({
    name: name.trim() === '' ? GIVE_A_NAME : undefined,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    save.mutate({ name: name.trim(), type, onBudget, closed });
    onDone();
  };
  return {
    name,
    setName,
    type,
    setType,
    onBudget,
    setOnBudget,
    closed,
    setClosed,
    problems,
    show,
    submit,
  };
}
