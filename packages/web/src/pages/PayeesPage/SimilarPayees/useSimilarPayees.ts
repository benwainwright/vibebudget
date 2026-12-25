import { useState } from 'react';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { type PayeeSummary } from '@budget/core';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';

export function useSimilarPayees() {
  const [all, setAll] = useState(false);
  const notSame = useOptimistic({
    mutationFn: ({ group, leaveOut }: { group: PayeeSummary[]; leaveOut?: string }) => {
      const names = group.map((payee) => payee.name);
      return unwrap(
        client.payees['not-same'].$post({
          json: leaveOut ? { payee: leaveOut, others: names.filter((name) => name !== leaveOut) } : { payees: names },
        }),
      );
    },
    affects: [['payees', 'similar']],
    update: (queryClient, { group, leaveOut }) => {
      updateList<PayeeSummary[]>({
        queryClient,
        queryKey: ['payees', 'similar'],
        change: (list) =>
          list
            .map((other) =>
              other[0]?.name === group[0]?.name ? (leaveOut ? other.filter((payee) => payee.name !== leaveOut) : []) : other,
            )
            .filter((other) => other.length > 1),
      });
    },
  });
  return { all, setAll, notSame };
}
