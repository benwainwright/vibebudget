import { useQueryValues } from '../QueryInput/useQueryValues.ts';
import { parseRuleStatement } from '@budget/core';
import { type QueryEditorProperties } from './QueryEditor.tsx';

export function useQueryEditor({ value, rule = false }: Pick<QueryEditorProperties, 'value' | 'rule'>) {
  const valuesFor = useQueryValues([], { rule });
  const statement = rule ? parseRuleStatement(value) : null;
  return { valuesFor, statement };
}
