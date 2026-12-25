import type { PotSettings } from '@budget/core';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { queries } from '../../queries/queries.ts';
import { useAccounts, usePotList } from '../../queries/use-queries.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';

export function usePotsNav() {
  const list = usePotList();
  const { data } = useAccounts();
  const { pathname } = useLocation();
  const [choosing, setChoosing] = useState(false);
  const save = useOptimistic({
    mutationFn: (hiddenPotIds: PotSettings['hiddenPotIds']) => unwrap(client.pots.settings.$patch({ json: { hiddenPotIds } })),
    scope: 'pot-settings',
    affects: [['pots']],
    update: (cache, hiddenPotIds) =>
      cache.setQueryData(queries.potList().queryKey, (old) => ({ ...(old as NonNullable<typeof old>), hiddenPotIds })),
  });
  const shownAccounts = new Set(data?.filter((account) => !account.closed && !account.hidden).map((account) => account.id));
  const accounts = (list.data?.accounts ?? []).filter((account) => shownAccounts.has(account.accountId));
  const hidden = new Set(list.data?.hiddenPotIds);
  const toggle = (potId: string) => {
    save.mutate(hidden.has(potId) ? [...hidden].filter((id) => id !== potId) : [...hidden, potId]);
  };
  return { error: list.error, accounts, hidden, pathname, choosing, setChoosing, toggle };
}
