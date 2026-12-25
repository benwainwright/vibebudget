import { quoteValue, type QueryCompletion } from '@budget/core';
import { MAX_SUGGESTIONS, type QuerySuggestion, type ValueField, type ValuesFor } from './types.ts';

const isWordy = (field: ValueField, value: string) => (field === 'date' || field === 'month') && value.includes(' ');

export function suggestValues({ field, prefix, inList }: QueryCompletion, valuesFor: ValuesFor): QuerySuggestion[] {
  const typed = prefix.toLowerCase();
  const startsWithTyped = (value: string) => value.toLowerCase().startsWith(typed);
  const written = (value: string) => (isWordy(field as ValueField, value) ? value : quoteValue(value));
  return [...new Set(valuesFor(field as ValueField))]
    .filter((value) => value.toLowerCase().includes(typed) && value.toLowerCase() !== typed)
    .toSorted((first, second) => Number(startsWithTyped(second)) - Number(startsWithTyped(first)))
    .slice(0, MAX_SUGGESTIONS)
    .map((value) => ({ kind: 'value', label: value, insert: inList ? written(value) : `${written(value)} ` }));
}
