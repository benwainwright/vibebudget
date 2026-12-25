import { addDays, toIsoDate } from '@budget/core';
import { useScheduleSuggestions } from '../../../queries/use-queries.ts';

const NEW_DAYS = 14;

export function usePossibleSchedules() {
  const suggestions = useScheduleSuggestions('recent').data ?? [];
  const since = addDays(toIsoDate(new Date()), -NEW_DAYS);
  return { recent: suggestions.filter((suggestion) => suggestion.lastDate >= since) };
}
