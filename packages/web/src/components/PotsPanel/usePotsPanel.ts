import { usePots } from '#src/queries/use-queries.ts';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import type { PotSettings } from '@budget/core';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { syncPots } from '#src/pot-sync/sync-pots.ts';
import { queries } from '#src/queries/queries.ts';
import type { PotStatus } from '#src/components/PotSelect/PotSelect.tsx';

export function usePotsPanel() {
  const status = usePots();
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const save = useOptimistic({
    mutationFn: (changes: Partial<PotSettings>) => unwrap(client.pots.settings.$patch({ json: changes })),
    scope: 'pot-settings',
    affects: [['pots'], ['budget']],
    update: (cache, changes) =>
      cache.setQueryData(queries.pots().queryKey, (data) => {
        const current = data as PotStatus;
        return { ...current, settings: { ...current.settings, ...changes } };
      }),
  });
  const sync = async () => {
    setSyncing(true);
    await syncPots(queryClient);
    setSyncing(false);
  };
  return { status, syncing, sync, save };
}
