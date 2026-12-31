import { useQueryValues } from '#src/components/domain/rules/QueryInput/useQueryValues.ts';
import { parseRuleStatement } from '@budget/core';
import type { QueryEditorProperties } from './QueryEditor.tsx';

export function useQueryEditor({ value, rule }: Required<Pick<QueryEditorProperties, 'value' | 'rule'>>) {
  const listValues = useQueryValues({ rule });
  const statement = rule ? parseRuleStatement(value) : null;
  const matched = statement?.ok === true ? statement.statement.where : '';
  return { listValues, matched: rule ? matched : value };
}
