import { hasText } from '@budget/core';
import { type QueryKey, type QueryClient, useQueryClient, useMutation } from '@tanstack/react-query';
import { notifyError } from '#src/notify/notify.ts';
import { schedulePotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { queries } from './queries.ts';
import { refreshOnceQuiet } from './refresh-once-quiet.ts';

export interface OptimisticOptions<TInput, TResult> {
  mutationFn: (input: TInput) => Promise<TResult>;
  affects: QueryKey[];
  scope?: string;
  update: (queryClient: QueryClient, input: TInput) => void;
}

type Snapshot = [QueryKey, unknown][];

function restore(queryClient: QueryClient, snapshot: Snapshot = []) {
  for (const [queryKey, data] of snapshot) {
    queryClient.setQueryData(queryKey, data);
  }
}

function refresh(queryClient: QueryClient, keys: QueryKey[]) {
  const isBudgetChanged = keys.some(([key]) => key === 'budget');
  if (isBudgetChanged) {
    schedulePotSync(queryClient);
    void queryClient.invalidateQueries({ queryKey: queries.pots().queryKey, exact: true, refetchType: 'none' });
  }
  refreshOnceQuiet(queryClient, isBudgetChanged ? [...keys, ['history']] : keys);
}

export function useOptimistic<TInput, TResult>({ mutationFn, affects, scope, update }: OptimisticOptions<TInput, TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    ...(hasText(scope) && { scope: { id: scope } }),
    onMutate: async (input: TInput) => {
      await Promise.all(affects.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const snapshot: Snapshot = affects.flatMap((queryKey) => queryClient.getQueriesData({ queryKey }));
      update(queryClient, input);
      return { snapshot };
    },
    onError: (...[error, , context]) => {
      restore(queryClient, context?.snapshot);
      notifyError(error);
    },
    onSettled: () => {
      refresh(queryClient, affects);
    },
  });
}
