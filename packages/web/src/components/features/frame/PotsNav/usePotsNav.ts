import { requirePresent } from '@budget/core';
import type { PotSettings } from '@budget/core';
import { useState } from 'react';
import { useShownPlace } from '#src/components/features/frame/Layout/useShownPlace.ts';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { queries } from '#src/queries/queries.ts';
import { useAccounts, usePotList } from '#src/queries/use-queries.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

export function usePotsNav() {
  const list = usePotList();
  const { data } = useAccounts();
  const { path } = useShownPlace();
  const [choosing, setChoosing] = useState(false);
  const save = useOptimistic({
    mutationFn: (hiddenPotIds: PotSettings['hiddenPotIds']) => unwrap(client.pots.settings.$patch({ json: { hiddenPotIds } })),
    scope: 'pot-settings',
    affects: [['pots']],
    update: (cache, hiddenPotIds) => cache.setQueryData(queries.potList().queryKey, (old) => ({ ...requirePresent(old), hiddenPotIds })),
  });
  const shownAccounts = new Set(data?.filter((account) => !account.closed && !account.hidden).map((account) => account.id));
  const accounts = (list.data?.accounts ?? []).filter((account) => shownAccounts.has(account.accountId));
  const hidden = new Set(list.data?.hiddenPotIds);
  const toggle = (potId: string) => {
    save.mutate(hidden.has(potId) ? [...hidden].filter((id) => id !== potId) : [...hidden, potId]);
  };
  return { hasFailed: list.isLoadingError, accounts, hidden, path, choosing, setChoosing, toggle };
}
