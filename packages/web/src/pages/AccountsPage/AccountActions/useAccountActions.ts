import { useState } from 'react';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { type Account } from '@budget/core';
import { type AccountActionsProperties } from './AccountActions.tsx';

export function useAccountActions({ account }: AccountActionsProperties) {
  const [confirming, setConfirming] = useState<'unlink' | 'delete' | 'edit' | 'statement' | null>(null);
  const hide = useOptimistic({
    mutationFn: (isHidden: boolean) => unwrap(client.accounts[':id'].$patch({ param: { id: account.id }, json: { hidden: isHidden } })),
    affects: [['accounts']],
    update: (queryClient, hidden) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) => accounts.map((item) => (item.id === account.id ? { ...item, hidden } : item)),
      });
    },
  });
  const unlink = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].unlink.$post({ param: { id } })),
    affects: [['accounts'], ['pots']],
    update: (queryClient, id) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) => accounts.map((item) => (item.id === id ? { ...item, bank: null } : item)),
      });
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].$delete({ param: { id } })),
    affects: [['accounts'], ['budget'], ['transactions'], ['pots']],
    update: (queryClient, id) => {
      updateList<Account>({ queryClient, queryKey: ['accounts'], change: (accounts) => accounts.filter((item) => item.id !== id) });
    },
  });
  return { confirming, setConfirming, hide, unlink, remove };
}
