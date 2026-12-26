import { sentOnce } from '#src/offline/sent-once.ts';
import type { Rule } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { inOrder, updateList } from '#src/cache/lists.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

const RULES = ['rules'];

const updateRules = (queryClient: QueryClient, change: (rules: Rule[]) => Rule[]) => {
  updateList<Rule>({ queryClient, queryKey: RULES, change });
};

export function useRuleChanges() {
  const toggle = useOptimistic({
    mutationFn: ({ id, enabled }: Pick<Rule, 'id' | 'enabled'>) =>
      unwrap(client.rules[':id'].$patch({ param: { id }, json: { enabled } }, sentOnce())),
    kept: ({ enabled }) => ({ label: `Turn a rule ${enabled ? 'on' : 'off'}` }),
    affects: [RULES],
    update: (queryClient, { id, enabled }) => {
      updateRules(queryClient, (rules) => rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)));
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.rules[':id'].$delete({ param: { id } }, sentOnce())),
    kept: () => ({ label: 'Delete a rule' }),
    affects: [RULES],
    update: (queryClient, id) => {
      updateRules(queryClient, (rules) => rules.filter((rule) => rule.id !== id));
    },
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.rules.order.$put({ json: { ids } }, sentOnce())),
    kept: () => ({ label: 'Reorder the rules' }),
    affects: [RULES],
    update: (queryClient, ids) => {
      updateRules(queryClient, (rules) => inOrder(rules, ids));
    },
  });
  return { toggle, remove, reorder };
}
