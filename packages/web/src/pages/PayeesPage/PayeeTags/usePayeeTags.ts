import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { type PayeeSummary } from '@budget/core';
import { type PayeeTagsProperties } from './PayeeTags.tsx';

export function usePayeeTags({ payee }: Pick<PayeeTagsProperties, 'payee'>) {
  const save = useOptimistic({
    mutationFn: (tags: string[]) => unwrap(client.payees.tags.$put({ json: { payee: payee.name, tags } })),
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
