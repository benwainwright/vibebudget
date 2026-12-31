import { QUERY_FIELDS, quoteValue, findValueIfKnown, type QueryCompletion } from '@budget/core';
import { MAX_SUGGESTIONS, type QuerySuggestion, type ValueField, type ValuesFor } from './types.ts';

const isWordy = (field: ValueField, value: string) => (field === 'date' || field === 'month') && value.includes(' ');

const isFlag = (field: ValueField) => findValueIfKnown(QUERY_FIELDS, field)?.kind === 'flag';

const ONLY_SEARCHED: Partial<Record<ValueField, readonly string[]>> = { category: ['Transfer', 'Split'] };

const canAssign = (field: ValueField, value: string) => findValueIfKnown(ONLY_SEARCHED, field)?.includes(value) !== true;

export function suggestValues({ expect, field, prefix }: QueryCompletion, listValues: ValuesFor): QuerySuggestion[] {
  if (field === undefined) {
    return [];
  }
  const typed = prefix.toLowerCase();
  const isTypedStart = (value: string) => value.toLowerCase().startsWith(typed);
  const writeValue = (value: string) => (isWordy(field, value) ? value : quoteValue(value));
  return [...new Set(expect === 'value' && isFlag(field) ? ['yes', 'no'] : listValues(field))]
    .filter((value) => expect !== 'assigned' || canAssign(field, value))
    .filter((value) => value.toLowerCase().includes(typed) && value.toLowerCase() !== typed)
    .toSorted((first, second) => Number(isTypedStart(second)) - Number(isTypedStart(first)))
    .slice(0, MAX_SUGGESTIONS)
    .map((value) => ({ kind: 'value', label: value, insert: writeValue(value) }));
}
