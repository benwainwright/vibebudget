import type { Rule } from '@budget/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Grid } from 'antd';
import { useState } from 'react';
import { useAccounts, useCategories, useRules } from '../../queries/use-queries.ts';
import { applyRules } from './apply-rules.ts';
import { useRuleChanges } from './useRuleChanges.ts';

export function useRulesPage() {
  const isNarrow = Grid.useBreakpoint().sm === false;
  const rules = useRules();
  const accounts = useAccounts().data ?? [];
  const categories = useCategories().data?.categories ?? [];
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const queryClient = useQueryClient();
  const apply = useMutation({ mutationFn: () => applyRules({ queryClient }) });
  return { isNarrow, rules, accounts, categories, editing, setEditing, apply, ...useRuleChanges() };
}

export type Rules = ReturnType<typeof useRulesPage>;
