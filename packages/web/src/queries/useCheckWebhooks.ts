import { useQueryClient, useMutation } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { queries } from './queries.ts';
import { notifyError } from '#src/notify/notify.ts';

export function useCheckWebhooks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(client.bank.webhooks.check.$post()),
    onSuccess: (statuses) => queryClient.setQueryData(queries.webhooks().queryKey, statuses),
    onError: notifyError,
  });
}
