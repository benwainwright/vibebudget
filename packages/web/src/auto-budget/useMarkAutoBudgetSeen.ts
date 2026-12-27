import { required } from '@budget/core';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import type { AutoBudgetRuns } from './useAutoBudgetRuns.ts';
import { notifyError } from '#src/notify/notify.ts';

export function useMarkAutoBudgetSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (startedAt: string) =>
      unwrap(client.budget.auto.runs.seen.$post({ json: { startedAt } })),
    onMutate: (startedAt) => {
      const current = required(queryClient.getQueryData<AutoBudgetRuns>(['auto-budget-runs']));
      const unseen = current.runs.filter(
        (run) => run.trigger.kind !== 'manual' && run.startedAt > startedAt,
      ).length;
      queryClient.setQueryData<AutoBudgetRuns>(['auto-budget-runs'], { ...current, unseen });
    },
    onError: notifyError,
  });
}
