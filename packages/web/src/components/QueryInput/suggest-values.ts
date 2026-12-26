import { quoteValue, type QueryCompletion } from '@budget/core';
import { MAX_SUGGESTIONS, type QuerySuggestion, type ValueField, type ValuesFor } from './types.ts';

const isWordy = (field: ValueField, value: string) => (field === 'date' || field === 'month') && value.includes(' ');

export function suggestValues({ field, prefix, inList }: QueryCompletion, valuesFor: ValuesFor): QuerySuggestion[] {
  if (field === undefined) {
    return [];
  }
  const typed = prefix.toLowerCase();
  const isTypedStart = (value: string) => value.toLowerCase().startsWith(typed);
  const written = (value: string) => (isWordy(field, value) ? value : quoteValue(value));
  return [...new Set(valuesFor(field))]
    .filter((value) => value.toLowerCase().includes(typed) && value.toLowerCase() !== typed)
    .toSorted((first, second) => Number(isTypedStart(second)) - Number(isTypedStart(first)))
    .slice(0, MAX_SUGGESTIONS)
    .map((value) => ({ kind: 'value', label: value, insert: inList === true ? written(value) : `${written(value)} ` }));
}
