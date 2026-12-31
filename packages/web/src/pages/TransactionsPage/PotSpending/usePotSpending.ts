import { useState } from 'react';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { useIsSpendable } from './useIsSpendable.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { updateList } from '#src/cache/lists.ts';
import { requirePresent, type Account } from '@budget/core';
import type { PotSpendingProperties } from './PotSpending.tsx';

export function usePotSpending({ pot }: Pick<PotSpendingProperties, 'pot'>) {
  const spentOn = pot.pot?.spentOn ?? null;
  const [choosing, setChoosing] = useState(false);
  const save = useOptimistic({
    mutationFn: (categoryId: string | null) =>
      unwrap(client.accounts[':id']['spent-on'].$put({ param: { id: pot.id }, json: { categoryId } })),
    scope: 'pot-spending',
    affects: [['accounts'], ['budget'], ['transactions'], ['dashboard'], ['pots']],
    update: (queryClient, categoryId) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) =>
          accounts.map((account) =>
            account.id === pot.id && account.pot
              ? { ...account, onBudget: categoryId === null, pot: { ...account.pot, spentOn: categoryId } }
              : account,
          ),
      });
    },
  });
  const isOn = choosing || spentOn !== null;
  const switchTo = (isSpent: boolean) => {
    setChoosing(isSpent);
    if (!isSpent && spentOn !== null) {
      save.mutate(null);
    }
  };
  return { spentOn, switchTo, save, isOn, isOffered: useIsSpendable(requirePresent(pot.pot).potId) };
}
