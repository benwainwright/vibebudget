import { useQueryClient, useMutation } from '@tanstack/react-query';
import { autoBudgetRequest, reportAutoBudget } from './report-auto-budget.ts';
import { notifyError } from '#src/notify/notify.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';

const AUTO_BUDGET_CHANGES = [['budget'], ['pots'], ['auto-budget-runs'], ['history']];

export function useAutoBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: autoBudgetRequest,
    onSuccess: reportAutoBudget,
    onError: notifyError,
    onSettled: () =>
      Promise.all(
        AUTO_BUDGET_CHANGES.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });
}

export function useRebudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (month: string) => {
      await unwrap(
        client.budget[':month']['reset-available'].$post({ param: { month }, json: {} }),
      );
      return autoBudgetRequest();
    },
    onSuccess: reportAutoBudget,
    onError: notifyError,
    onSettled: () =>
      Promise.all(
        AUTO_BUDGET_CHANGES.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });
}
