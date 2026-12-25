import { useAccounts, useCategories } from '../../queries/use-queries.ts';
import { useState, type SubmitEvent } from 'react';
import { fromChoice } from '../CategorySelect/category-options.tsx';
import { statementOf, readStatement } from '../../lib/rule-statements.ts';
import { useQueryClient } from '@tanstack/react-query';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { type RuleFields, type RuleFormProperties } from './RuleForm.tsx';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { applyRules } from '../../pages/RulesPage/apply-rules.ts';
import { updateList } from '../../cache/lists.ts';
import { type Rule, ruleSchema } from '@budget/core';
import { temporaryId } from '../../cache/temporary-id.ts';
import { firstProblem } from '../../lib/first-problem.ts';
import { notifyError } from '../../notify/notify.ts';

export function useRuleForm({ rule, initial, onDone }: RuleFormProperties) {
  const accounts = useAccounts();
  const categories = useCategories();
  const [name, setName] = useState(rule?.name ?? initial?.name ?? '');
  const categoryList = categories.data?.categories ?? [];
  const accountList = accounts.data ?? [];
  const action = rule ?? (initial && { query: initial.query, payee: initial.payee ?? null, memo: null, ...fromChoice(initial.categoryId) });
  const [statement, setStatement] = useState(() =>
    action ? statementOf({ rule: action, categories: categoryList, accounts: accountList }) : '',
  );
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [overwrite, setOverwrite] = useState(false);
  const queryClient = useQueryClient();
  const save = useOptimistic({
    mutationFn: async ({ apply, overwrite, ...input }: RuleFields & { apply: boolean; overwrite: boolean }) => {
      const saved = rule
        ? await unwrap(client.rules[':id'].$patch({ param: { id: rule.id }, json: input }))
        : await unwrap(client.rules.$post({ json: input }));
      if (apply) await applyRules({ queryClient, recategorise: overwrite, ruleId: saved.id });
      return saved;
    },
    affects: [['rules']],
    update: (queryClient, { apply: _apply, overwrite: __, ...input }) => {
      updateList<Rule>({
        queryClient,
        queryKey: ['rules'],
        change: (rules) =>
          rule
            ? rules.map((existing) => (existing.id === rule.id ? { ...existing, ...input } : existing))
            : [...rules, { id: temporaryId(), sortOrder: Number.MAX_SAFE_INTEGER, ...input }],
      });
    },
  });
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const isApply = (event.nativeEvent as globalThis.SubmitEvent).submitter?.getAttribute('value') === 'apply';
    const read = readStatement({ text: statement, categories: categoryList, accounts: accountList, was: action });
    const input = {
      name,
      ...(read.ok ? read.rule : { query: '', categoryId: null, transferAccountId: null, payee: null, memo: null }),
      enabled,
    };
    const problem = read.ok || name.trim() === '' ? firstProblem(ruleSchema.safeParse(input)) : read.message;
    if (problem) {
      notifyError(new Error(problem));
      return;
    }
    save.mutate({ ...input, apply: isApply, overwrite });
    onDone();
  };
  return { name, setName, statement, setStatement, enabled, setEnabled, overwrite, setOverwrite, submit };
}
