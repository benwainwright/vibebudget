import { findToday } from '#src/lib/find-today.ts';
import { addDays } from '@budget/core';
import { useScheduleSuggestions } from '#src/queries/use-queries.ts';

const NEW_DAYS = 14;

export function usePossibleSchedules() {
  const suggestions = useScheduleSuggestions('recent').data ?? [];
  const since = addDays(findToday(), -NEW_DAYS);
  return { recent: suggestions.filter((suggestion) => suggestion.lastDate >= since) };
}
