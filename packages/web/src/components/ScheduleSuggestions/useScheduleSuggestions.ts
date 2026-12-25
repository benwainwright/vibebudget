import { useState } from 'react';
import { type ScheduleSuggestion } from '@budget/core';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateList } from '../../cache/lists.ts';

export function useScheduleSuggestions() {
  const [creating, setCreating] = useState<ScheduleSuggestion | null>(null);
  const dismiss = useOptimistic({
    mutationFn: (key: string) => unwrap(client.recurring.suggestions.dismiss.$post({ json: { key } })),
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
