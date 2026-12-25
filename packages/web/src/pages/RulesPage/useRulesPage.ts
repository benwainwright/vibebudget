import type { Rule } from '@budget/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useFirstRows } from '#src/components/FirstRows/useFirstRows.ts';
import { useAccounts, useCategories, useRules } from '#src/queries/use-queries.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { applyRules } from './apply-rules.ts';
import { useRuleChanges } from './useRuleChanges.ts';

const ROWS_ON_SCREEN = 12;

export function useRulesPage() {
  const isNarrow = !useIsAtLeast('sm');
  const rules = useRules();
  const accounts = useAccounts().data ?? [];
  const categories = useCategories().data?.categories ?? [];
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const queryClient = useQueryClient();
  const apply = useMutation({ mutationFn: () => applyRules({ queryClient }) });
  const shown = useFirstRows({ items: rules.data ?? [], count: ROWS_ON_SCREEN });
  return { isNarrow, rules, shown, accounts, categories, editing, setEditing, apply, ...useRuleChanges() };
}

export type Rules = ReturnType<typeof useRulesPage>;
