import { required } from '@budget/core';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { updateList } from '#src/cache/lists.ts';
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
        change: (accounts) =>
          accounts.map((item) =>
            item.id === id ? { ...item, balance: required(account.bankBalance) } : item,
          ),
      });
    },
  });
  return reconcile;
}
