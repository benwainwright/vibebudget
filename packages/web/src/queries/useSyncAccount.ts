import { useQueryClient, useMutation, useMutationState } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifySuccess, notifyError } from '#src/notify/notify.ts';
import { reportAutoBudget } from '#src/auto-budget/report-auto-budget.ts';
import { schedulePotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { IMPORTED_DATA } from './imported-data.ts';

const SYNC_KEY = ['sync-account'];

export function useSyncAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: SYNC_KEY,
    mutationFn: (id: string) => unwrap(client.accounts[':id'].sync.$post({ param: { id } })),
    onSuccess: (result) => {
      notifySuccess(
        `Imported ${String(result.imported)} new transaction${result.imported === 1 ? '' : 's'}`,
      );
      if ('autoBudget' in result) {
        reportAutoBudget(result.autoBudget);
      }
    },
    onError: notifyError,
    onSettled: () => {
      schedulePotSync(queryClient);
      return Promise.all(
        IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export const useSyncingAccounts = () =>
  useMutationState({
    filters: { mutationKey: SYNC_KEY, status: 'pending' },
    select: (mutation) => String(mutation.state.variables),
  });
