import { notifyManager, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

export function useCacheValue<Value extends number | boolean | null>(
  read: (queryClient: QueryClient) => Value,
): Value {
  const queryClient = useQueryClient();
  const follow = (onChange: () => void) =>
    queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange));
  return useSyncExternalStore(follow, () => read(queryClient));
}
