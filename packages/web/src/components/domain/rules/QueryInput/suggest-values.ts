import { QUERY_FIELDS, quoteValue, valueIfKnown, type QueryCompletion } from '@budget/core';
import { MAX_SUGGESTIONS, type QuerySuggestion, type ValueField, type ValuesFor } from './types.ts';

const isWordy = (field: ValueField, value: string) => (field === 'date' || field === 'month') && value.includes(' ');

const isFlag = (field: ValueField) => valueIfKnown(QUERY_FIELDS, field)?.kind === 'flag';

export function suggestValues({ expect, field, prefix }: QueryCompletion, valuesFor: ValuesFor): QuerySuggestion[] {
  if (field === undefined) {
    return [];
  }
  const typed = prefix.toLowerCase();
  const isTypedStart = (value: string) => value.toLowerCase().startsWith(typed);
  const written = (value: string) => (isWordy(field, value) ? value : quoteValue(value));
  return [...new Set(expect === 'value' && isFlag(field) ? ['yes', 'no'] : valuesFor(field))]
    .filter((value) => value.toLowerCase().includes(typed) && value.toLowerCase() !== typed)
    .toSorted((first, second) => Number(isTypedStart(second)) - Number(isTypedStart(first)))
    .slice(0, MAX_SUGGESTIONS)
    .map((value) => ({ kind: 'value', label: value, insert: written(value) }));
}
