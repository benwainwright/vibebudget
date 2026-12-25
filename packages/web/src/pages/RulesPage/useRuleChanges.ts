import type { Rule } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { inOrder, updateList } from '../../cache/lists.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';

const RULES = ['rules'];

const updateRules = (queryClient: QueryClient, change: (rules: Rule[]) => Rule[]) => {
  updateList<Rule>({ queryClient, queryKey: RULES, change });
};

export function useRuleChanges() {
  const toggle = useOptimistic({
    mutationFn: ({ id, enabled }: Pick<Rule, 'id' | 'enabled'>) => unwrap(client.rules[':id'].$patch({ param: { id }, json: { enabled } })),
    affects: [RULES],
    update: (queryClient, { id, enabled }) => {
      updateRules(queryClient, (rules) => rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)));
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.rules[':id'].$delete({ param: { id } })),
    affects: [RULES],
    update: (queryClient, id) => {
      updateRules(queryClient, (rules) => rules.filter((rule) => rule.id !== id));
    },
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.rules.order.$put({ json: { ids } })),
    affects: [RULES],
    update: (queryClient, ids) => {
      updateRules(queryClient, (rules) => inOrder(rules, ids));
    },
  });
  return { toggle, remove, reorder };
}
