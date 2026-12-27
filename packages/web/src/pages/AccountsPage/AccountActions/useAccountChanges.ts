import type { Account } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { IMPORTED_DATA } from '#src/queries/imported-data.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

const ACCOUNTS = ['accounts'];

export function useAccountChanges(account: Account) {
  const { id } = account;
  const changeAccounts = (queryClient: QueryClient, change: (accounts: Account[]) => Account[]) => {
    updateList<Account>({ queryClient, queryKey: ACCOUNTS, change });
  };
  const changeThis = (queryClient: QueryClient, change: Partial<Account>) => {
    changeAccounts(queryClient, (accounts) => accounts.map((item) => (item.id === id ? { ...item, ...change } : item)));
  };
  const hide = useOptimistic({
    mutationFn: (change: Pick<Account, 'hidden'>) => unwrap(client.accounts[':id'].$patch({ param: { id }, json: change })),
    affects: [ACCOUNTS],
    update: changeThis,
  });
  const unlink = useOptimistic({
    mutationFn: () => unwrap(client.accounts[':id'].unlink.$post({ param: { id } })),
    affects: [ACCOUNTS, ['pots']],
    update: (queryClient) => {
      changeThis(queryClient, { bank: null });
    },
  });
  const remove = useOptimistic({
    mutationFn: () => unwrap(client.accounts[':id'].$delete({ param: { id } })),
    affects: [...IMPORTED_DATA, ['pots'], ['rules']],
    update: (queryClient) => {
      changeAccounts(queryClient, (accounts) => accounts.filter((item) => item.id !== id));
    },
  });
  return { hide, unlink, remove };
}
