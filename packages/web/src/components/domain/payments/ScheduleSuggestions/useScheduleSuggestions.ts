import { sentOnce } from '#src/offline/sent-once.ts';
import { useState } from 'react';
import { type ScheduleSuggestion } from '@budget/core';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { updateList } from '#src/cache/lists.ts';

export function useScheduleSuggestions() {
  const [creating, setCreating] = useState<ScheduleSuggestion | null>(null);
  const dismiss = useOptimistic({
    mutationFn: (key: string) =>
      unwrap(client.recurring.suggestions.dismiss.$post({ json: { key } }, sentOnce())),
    kept: () => ({ label: 'Dismiss a possible scheduled payment' }),
    affects: [['recurring', 'suggestions']],
    update: (queryClient, key) => {
      for (const scope of ['recent', 'all'] as const) {
        updateList<ScheduleSuggestion>({
          queryClient,
          queryKey: ['recurring', 'suggestions', scope],
          change: (list) => list.filter((item) => item.key !== key),
        });
      }
    },
  });
  return { creating, setCreating, dismiss };
}
