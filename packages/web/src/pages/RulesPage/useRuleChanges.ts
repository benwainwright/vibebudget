import { sendOnce } from '#src/offline/sent-once.ts';
import type { Rule } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { listInOrder, updateList } from '#src/cache/lists.ts';
import { useRemoveRule } from './useRemoveRule.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

const RULES = ['rules'];

const updateRules = (queryClient: QueryClient, change: (rules: Rule[]) => Rule[]) => {
  updateList<Rule>({ queryClient, queryKey: RULES, change });
};

export function useRuleChanges() {
  const toggle = useOptimistic({
    mutationFn: ({ id, enabled }: Pick<Rule, 'id' | 'enabled' | 'name'>) =>
      unwrap(client.rules[':id'].$patch({ param: { id }, json: { enabled } }, sendOnce())),
    kept: ({ enabled, name }) => ({ label: `Turn the rule ${name} ${enabled ? 'on' : 'off'}` }),
    affects: [RULES],
    update: (queryClient, { id, enabled }) => {
      updateRules(queryClient, (rules) => rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)));
    },
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.rules.order.$put({ json: { ids } }, sendOnce())),
    kept: () => ({ label: 'Reorder the rules' }),
    affects: [RULES],
    update: (queryClient, ids) => {
      updateRules(queryClient, (rules) => listInOrder(rules, ids));
    },
  });
  return { toggle, remove: useRemoveRule(), reorder };
}
