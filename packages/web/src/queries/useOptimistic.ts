import { type QueryKey, type QueryClient, useQueryClient, useMutation } from '@tanstack/react-query';
import { notifyError } from '../notify/notify.ts';
import { schedulePotSync } from '../pot-sync/schedule-pot-sync.ts';
import { refreshOnceQuiet } from './refresh-once-quiet.ts';

export interface OptimisticOptions<TInput, TResult> {
  mutationFn: (input: TInput) => Promise<TResult>;
  affects: QueryKey[];
  scope?: string;
  update: (queryClient: QueryClient, input: TInput) => void;
}

export function useOptimistic<TInput, TResult>(options: OptimisticOptions<TInput, TResult>) {
  const queryClient = useQueryClient();
  const keys = options.affects;
  return useMutation({
    mutationFn: options.mutationFn,
    ...(options.scope && { scope: { id: options.scope } }),
    onMutate: async (input: TInput) => {
      await Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const snapshot = keys.flatMap((queryKey) => queryClient.getQueriesData({ queryKey }));
      options.update(queryClient, input);
      return { snapshot };
    },
    onError: (error, _input, context) => {
      for (const [queryKey, data] of context?.snapshot ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
      notifyError(error);
    },
    onSettled: () => {
      if (keys.some(([key]) => key === 'budget')) schedulePotSync(queryClient);
      refreshOnceQuiet(queryClient, keys.some(([key]) => key === 'budget') ? [...keys, ['history']] : keys);
    },
  });
}
