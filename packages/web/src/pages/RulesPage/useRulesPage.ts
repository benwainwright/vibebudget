import { Grid } from 'antd';
import { useRules, useAccounts, useCategories } from '../../queries/use-queries.ts';
import { useState } from 'react';
import { type Rule } from '@budget/core';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateList, inOrder } from '../../cache/lists.ts';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { applyRules } from './apply-rules.ts';

export function useRulesPage() {
  const isNarrow = Grid.useBreakpoint().sm === false;
  const rules = useRules();
  const accounts = useAccounts();
  const categories = useCategories();
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const toggle = useOptimistic({
    mutationFn: (input: { id: string; enabled: boolean }) =>
      unwrap(client.rules[':id'].$patch({ param: { id: input.id }, json: { enabled: input.enabled } })),
    affects: [['rules']],
    update: (queryClient, { id, enabled }) => {
      updateList<Rule>({
        queryClient,
        queryKey: ['rules'],
        change: (rules) => rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)),
      });
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.rules[':id'].$delete({ param: { id } })),
    affects: [['rules']],
    update: (queryClient, id) => {
      updateList<Rule>({ queryClient, queryKey: ['rules'], change: (rules) => rules.filter((rule) => rule.id !== id) });
    },
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.rules.order.$put({ json: { ids } })),
    affects: [['rules']],
    update: (queryClient, ids) => {
      updateList<Rule>({ queryClient, queryKey: ['rules'], change: (rules) => inOrder(rules, ids) });
    },
  });
  const queryClient = useQueryClient();
  const apply = useMutation({ mutationFn: () => applyRules({ queryClient }) });
  const list = rules.data ?? [];
  const ids = list.map((rule) => rule.id);
  return { isNarrow, rules, accounts, categories, editing, setEditing, toggle, remove, reorder, apply, list, ids };
}
