import { requirePresent, type PotSettings } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { queries } from './queries.ts';
import { useOptimistic } from './useOptimistic.ts';

export const useSavePotSettings = () =>
  useOptimistic({
    mutationFn: (changes: Partial<PotSettings>) => unwrap(client.pots.settings.$patch({ json: changes })),
    scope: 'pot-settings',
    affects: [['pots'], ['budget']],
    update: (cache, changes) =>
      cache.setQueryData(queries.pots().queryKey, (data) => {
        const current = requirePresent(data);
        return { ...current, settings: { ...current.settings, ...changes } };
      }),
  });
