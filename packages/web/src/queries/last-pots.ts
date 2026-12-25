import type { QueryClient } from '@tanstack/react-query';

export const POTS_CACHE = { staleTime: 30 * 60_000, refetchOnWindowFocus: false } as const;

export function lastPots<T>(cache: QueryClient, queryKey: readonly string[]): T | undefined {
  const saved = localStorage.getItem(`budget.last.${queryKey.join('.')}`);
  return cache.getQueryData<T>(queryKey) ?? (saved ? (JSON.parse(saved) as T) : undefined);
}

export function keepPots(queryKey: readonly string[], value: unknown) {
  localStorage.setItem(`budget.last.${queryKey.join('.')}`, JSON.stringify(value));
}
