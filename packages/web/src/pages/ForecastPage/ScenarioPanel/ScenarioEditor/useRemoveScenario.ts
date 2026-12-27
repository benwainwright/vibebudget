import { sentOnce } from '#src/offline/sent-once.ts';
import type { Scenario } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { queries } from '#src/queries/queries.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

export function useRemoveScenario(onDeleted: () => void) {
  const { queryKey } = queries.scenarios();
  const { mutate } = useOptimistic({
    mutationFn: (id: string) =>
      unwrap(client.scenarios[':id'].$delete({ param: { id } }, sentOnce())),
    kept: () => ({ label: 'Delete a scenario' }),
    affects: [queryKey],
    update: (queryClient, id) => {
      updateList<Scenario>({
        queryClient,
        queryKey,
        change: (list) => list.filter((each) => each.id !== id),
      });
    },
  });
  return (id: string) => {
    mutate(id);
    onDeleted();
  };
}
