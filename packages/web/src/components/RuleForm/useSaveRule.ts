import type { Rule } from '@budget/core';
import { useQueryClient } from '@tanstack/react-query';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { updateList } from '../../cache/lists.ts';
import { temporaryId } from '../../cache/temporary-id.ts';
import { applyRules } from '../../pages/RulesPage/apply-rules.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import type { RuleFields } from './types.ts';

interface SaveRuleInput {
  fields: RuleFields;
  isApplied: boolean;
  isOverwriting: boolean;
}

export function useSaveRule(rule: Rule | null) {
  const queryClient = useQueryClient();
  return useOptimistic({
    mutationFn: async ({ fields, isApplied, isOverwriting }: SaveRuleInput) => {
      const saved = rule
        ? await unwrap(client.rules[':id'].$patch({ param: { id: rule.id }, json: fields }))
        : await unwrap(client.rules.$post({ json: fields }));
      if (isApplied) {
        await applyRules({ queryClient, recategorise: isOverwriting, ruleId: saved.id });
      }
      return saved;
    },
    affects: [['rules']],
    update: (cache, { fields }) => {
      updateList<Rule>({
        queryClient: cache,
        queryKey: ['rules'],
        change: (rules) =>
          rule
            ? rules.map((existing) => (existing.id === rule.id ? { ...existing, ...fields } : existing))
            : [...rules, { id: temporaryId(), sortOrder: Number.MAX_SAFE_INTEGER, ...fields }],
      });
    },
  });
}
