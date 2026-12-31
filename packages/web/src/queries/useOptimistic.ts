import { hasText } from '@budget/core';
import { type Query, type QueryKey, type QueryClient, useQueryClient, useMutation } from '@tanstack/react-query';
import { notifyError } from '#src/notify/notify.ts';
import { wasKeptForLater, type KeptNote } from '#src/offline/keep-for-later.ts';
import { isUnreachable } from '#src/offline/unreachable-error.ts';
import { requestPotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { queries } from './queries.ts';
import { refreshOnceQuiet } from './refresh-once-quiet.ts';

export interface OptimisticOptions<TInput, TResult> {
  mutationFn: (input: TInput) => Promise<TResult>;
  affects: QueryKey[];
  scope?: string;
  update: (queryClient: QueryClient, input: TInput) => void;
  kept?: (input: TInput, queryClient: QueryClient) => KeptNote | undefined;
}

interface Saved {
  readonly query: Query;
  readonly data: unknown;
}

const takeSnapshot = (queryClient: QueryClient, queryKey: QueryKey): Saved[] =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey })
    .map((query) => ({ query, data: query.state.data }));

function restore(queryClient: QueryClient, snapshot: readonly Saved[] = []) {
  const cache = queryClient.getQueryCache();
  const stillHeld = snapshot.filter(({ query }) => cache.get(query.queryHash) === query);
  for (const { query, data } of stillHeld) {
    queryClient.setQueryData(query.queryKey, data);
  }
}

function refresh(queryClient: QueryClient, { affects, error }: { affects: QueryKey[]; error: Error | null }) {
  const isBudgetChanged = affects.some(([key]) => key === 'budget');
  if (isBudgetChanged) {
    void queryClient.invalidateQueries({ queryKey: queries.pots().queryKey, exact: true, refetchType: 'none' });
  }
  if (isBudgetChanged && !isUnreachable(error)) {
    requestPotSync(queryClient);
  }
  refreshOnceQuiet(queryClient, isBudgetChanged ? [...affects, ['history']] : affects);
}

async function showAtOnce<TInput, TResult>(
  queryClient: QueryClient,
  { input, affects, update, kept }: Pick<OptimisticOptions<TInput, TResult>, 'affects' | 'update' | 'kept'> & { input: TInput },
) {
  await Promise.all(affects.map((queryKey) => queryClient.cancelQueries({ queryKey })));
  const snapshot = affects.flatMap((queryKey) => takeSnapshot(queryClient, queryKey));
  const note = kept?.(input, queryClient);
  update(queryClient, input);
  return { snapshot, note };
}

export function useOptimistic<TInput, TResult>({ mutationFn, affects, scope, update, kept }: OptimisticOptions<TInput, TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    ...(hasText(scope) && { scope: { id: scope } }),
    onMutate: (input: TInput) => showAtOnce(queryClient, { input, affects, update, ...(kept && { kept }) }),
    onError: (...[error, , context]) => {
      if (wasKeptForLater(error, context?.note)) {
        return;
      }
      restore(queryClient, context?.snapshot);
      notifyError(error);
    },
    onSettled: (...[, error]) => {
      refresh(queryClient, { affects, error });
    },
  });
}
