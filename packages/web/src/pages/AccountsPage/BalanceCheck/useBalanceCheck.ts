import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import type { Account } from '@budget/core';
import type { BalanceCheckProperties } from './BalanceCheck.tsx';

type UseBalanceCheckInput = Readonly<Pick<BalanceCheckProperties, 'account'>>;

export function useBalanceCheck({ account }: UseBalanceCheckInput) {
  const reconcile = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].reconcile.$post({ param: { id } })),
    affects: [['accounts'], ['budget'], ['transactions']],
    update: (queryClient, id) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) => accounts.map((item) => (item.id === id ? { ...item, balance: account.bankBalance as number } : item)),
      });
    },
  });
  return reconcile;
}
