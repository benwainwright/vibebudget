import { sentOnce } from '#src/offline/sent-once.ts';
import type { Rule } from '@budget/core';
import { useQueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { temporaryId } from '#src/cache/temporary-id.ts';
import { applyRules } from '#src/pages/RulesPage/apply-rules.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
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
        ? await unwrap(
            client.rules[':id'].$patch({ param: { id: rule.id }, json: fields }, sentOnce()),
          )
        : await unwrap(client.rules.$post({ json: fields }, sentOnce()));
      if (isApplied) {
        await applyRules({ queryClient, recategorise: isOverwriting, ruleId: saved.id });
      }
      return saved;
    },
    affects: [['rules']],
    kept: ({ fields, isApplied }) =>
      isApplied ? undefined : { label: `Save the rule ${fields.name}` },
    update: (cache, { fields }) => {
      updateList<Rule>({
        queryClient: cache,
        queryKey: ['rules'],
        change: (rules) =>
          rule
            ? rules.map((existing) =>
                existing.id === rule.id ? { ...existing, ...fields } : existing,
              )
            : [...rules, { id: temporaryId(), sortOrder: Number.MAX_SAFE_INTEGER, ...fields }],
      });
    },
  });
}
