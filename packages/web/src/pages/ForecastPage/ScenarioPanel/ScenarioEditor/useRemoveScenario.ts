import { useMutation, useQueryClient } from '@tanstack/react-query';
import { client } from '../../../../api/client.ts';
import { unwrap } from '../../../../api/unwrap.ts';
import { notifyError } from '../../../../notify/notify.ts';
import { queries } from '../../../../queries/queries.ts';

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
