import { sentOnce } from '#src/offline/sent-once.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { updateList } from '#src/cache/lists.ts';
import { type PayeeSummary } from '@budget/core';
import { type PayeeTagsProperties } from './PayeeTags.tsx';

export function usePayeeTags({ payee }: Pick<PayeeTagsProperties, 'payee'>) {
  const save = useOptimistic({
    mutationFn: (tags: string[]) => unwrap(client.payees.tags.$put({ json: { payee: payee.name, tags } }, sentOnce())),
    kept: () => ({ label: `Change the tags for ${payee.name}` }),
    scope: 'payee-tags',
    affects: [['payees'], ['transactions']],
    update: (queryClient, tags) => {
      updateList<PayeeSummary>({
        queryClient,
        queryKey: ['payees'],
        change: (list) => list.map((other) => (other.name === payee.name ? { ...other, tags } : other)),
      });
    },
  });
  return { save };
}
