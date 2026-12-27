import { useQueryValues } from '#src/components/domain/rules/QueryInput/useQueryValues.ts';
import { parseRuleStatement } from '@budget/core';
import { type QueryEditorProperties } from './QueryEditor.tsx';

export function useQueryEditor({
  value,
  rule = false,
}: Pick<QueryEditorProperties, 'value' | 'rule'>) {
  const valuesFor = useQueryValues({ rule });
  const statement = rule ? parseRuleStatement(value) : null;
  const matched = statement?.ok === true ? statement.statement.where : '';
  return { valuesFor, matched: rule ? matched : value };
}
