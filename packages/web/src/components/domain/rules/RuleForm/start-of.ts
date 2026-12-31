import type { Rule } from '@budget/core';
import { buildFromChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import type { RuleStart } from './types.ts';

export function startOf(rule: Rule | null, initial: RuleStart | undefined) {
  if (rule) {
    return { name: rule.name, enabled: rule.enabled, action: rule };
  }
  if (!initial) {
    return { name: '', enabled: true, action: undefined };
  }
  const { name, query, payee = null, categoryId } = initial;
  return { name, enabled: true, action: { query, payee, memo: null, ...buildFromChoice(categoryId) } };
}
