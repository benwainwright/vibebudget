import { sentOnce } from '#src/offline/sent-once.ts';
import { hasText, type PayeeSummary } from '@budget/core';
import { useState } from 'react';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

const SIMILAR = ['payees', 'similar'];

interface NotSame {
  group: PayeeSummary[];
  leaveOut?: string;
}

const answerOf = ({ group, leaveOut }: NotSame) => {
  const names = group.map((payee) => payee.name);
  return hasText(leaveOut)
    ? { payee: leaveOut, others: names.filter((name) => name !== leaveOut) }
    : { payees: names };
};

const remaining = ({ group, leaveOut }: NotSame) =>
  hasText(leaveOut) ? group.filter((payee) => payee.name !== leaveOut) : [];

export function useSimilarPayees() {
  const [all, setAll] = useState(false);
  const notSame = useOptimistic({
    mutationFn: (input: NotSame) =>
      unwrap(client.payees['not-same'].$post({ json: answerOf(input) }, sentOnce())),
    kept: () => ({ label: 'Keep some payees apart' }),
    affects: [SIMILAR],
    update: (queryClient, { group, leaveOut }) => {
      const answered = group[0]?.name;
      updateList<PayeeSummary[]>({
        queryClient,
        queryKey: SIMILAR,
        change: (list) =>
          list
            .map((other) =>
              other[0]?.name === answered
                ? remaining({ group: other, ...(hasText(leaveOut) && { leaveOut }) })
                : other,
            )
            .filter((other) => other.length > 1),
      });
    },
  });
  return { all, setAll, notSame };
}
