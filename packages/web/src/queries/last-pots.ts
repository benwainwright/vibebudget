import { MS_PER_MINUTE } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';

const POTS_KEEP_MINUTES = 30;

export const POTS_CACHE = { staleTime: POTS_KEEP_MINUTES * MS_PER_MINUTE, refetchOnWindowFocus: false } as const;

export function lastPots<T>(cache: QueryClient, queryKey: readonly string[]): T | undefined {
  const saved = localStorage.getItem(`budget.last.${queryKey.join('.')}`);
  return cache.getQueryData<T>(queryKey) ?? (saved ? (JSON.parse(saved) as T) : undefined);
}

export function keepPots(queryKey: readonly string[], value: unknown) {
  localStorage.setItem(`budget.last.${queryKey.join('.')}`, JSON.stringify(value));
}
