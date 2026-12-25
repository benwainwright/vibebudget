import { useMutation, useQueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { notifyError } from '#src/notify/notify.ts';
import { queries } from '#src/queries/queries.ts';

export function useRemoveScenario(onDeleted: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(client.scenarios[':id'].$delete({ param: { id } })),
    onSuccess: (_item, id) => {
      queryClient.setQueryData(queries.scenarios().queryKey, (list) => list?.filter((each) => each.id !== id));
      onDeleted();
    },
    onError: notifyError,
  });
}
