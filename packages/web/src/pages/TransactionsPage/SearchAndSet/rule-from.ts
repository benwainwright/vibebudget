import { hasText, MAX_NAME_LENGTH } from '@budget/core';
import type { RuleFields } from '#src/components/domain/rules/RuleForm/types.ts';
import { isClearingCategory, type WantedChanges } from './read-changes.ts';

const findFirstSet = ({ set }: WantedChanges) => [set.category, set.transfer, set.payee, set.memo].find((value) => hasText(value?.trim()));

function nameFor(wanted: WantedChanges): string {
  const name = `${findFirstSet(wanted)?.trim() ?? 'Clear the memo'}: ${wanted.where}`;
  return name.slice(0, MAX_NAME_LENGTH).trim();
}

export const canBeRule = ({ set }: WantedChanges) => !isClearingCategory(set);

export function toRule(wanted: WantedChanges): RuleFields {
  const { categoryId = null, transferAccountId = null, payee = null, memo = null } = wanted.changes;
  return { name: nameFor(wanted), query: wanted.where, categoryId, transferAccountId, payee, memo, enabled: true };
}
