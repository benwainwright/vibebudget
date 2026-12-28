import { isAwaited } from '#src/lib/is-awaited.ts';
import type { Rule } from '@budget/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useFirstRows } from '#src/components/core/FirstRows/useFirstRows.ts';
import { useAccounts, useCategories, useRules } from '#src/queries/use-queries.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { applyRulesWithNotice } from './apply-rules.ts';
import { useRuleChanges } from './useRuleChanges.ts';

const ROWS_ON_SCREEN = 12;

export function useRulesPage() {
  const isNarrow = !useIsAtLeast('sm');
  const rules = useRules();
  const knownAccounts = useAccounts();
  const knownCategories = useCategories();
  const accounts = knownAccounts.data ?? [];
  const categories = knownCategories.data?.categories ?? [];
  const isLoading = rules.isPending || isAwaited(knownAccounts) || isAwaited(knownCategories);
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const queryClient = useQueryClient();
  const apply = useMutation({ mutationFn: () => applyRulesWithNotice(queryClient), scope: { id: 'apply-rules' } });
  const shown = useFirstRows({ items: isLoading ? [] : (rules.data ?? []), count: ROWS_ON_SCREEN });
  return { isNarrow, isLoading, rules, shown, accounts, categories, editing, setEditing, apply, ...useRuleChanges() };
}

export type Rules = ReturnType<typeof useRulesPage>;
