import type { QueryClient, QueryKey } from '@tanstack/react-query';

const waitingToRefresh = new WeakMap<QueryClient, QueryKey[]>();

export function refreshOnceQuiet(queryClient: QueryClient, keys: readonly QueryKey[]) {
  const refresh = (all: readonly QueryKey[]) => {
    for (const queryKey of all) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
  if (queryClient.isMutating() <= 1) {
    refresh(keys);
    return;
  }
  const waiting = waitingToRefresh.get(queryClient);
  if (waiting) {
    waiting.push(...keys);
    return;
  }
  const all = [...keys];
  waitingToRefresh.set(queryClient, all);
  const stop = queryClient.getMutationCache().subscribe(() => {
    if (queryClient.isMutating() > 0) {
      return;
    }
    stop();
    waitingToRefresh.delete(queryClient);
    refresh(all);
  });
}
