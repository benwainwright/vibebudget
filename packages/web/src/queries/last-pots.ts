import { MS_PER_MINUTE, hasText, propertyOf } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';

const POTS_KEEP_MINUTES = 30;

export const POTS_CACHE = {
  staleTime: POTS_KEEP_MINUTES * MS_PER_MINUTE,
  refetchOnWindowFocus: false,
} as const;

interface LastPotsInput<Pots> {
  cache: QueryClient;
  queryKey: readonly string[];
  next: Pots;
}

const hasFieldsOf = <Pots extends object>(value: unknown, next: Pots): value is Pots =>
  Object.keys(next).every((key) => propertyOf(value, key) !== undefined);

export function lastPots<Pots extends object>({
  cache,
  queryKey,
  next,
}: LastPotsInput<Pots>): Pots | undefined {
  const saved = localStorage.getItem(`budget.last.${queryKey.join('.')}`);
  const last: unknown =
    cache.getQueryData(queryKey) ?? (hasText(saved) ? JSON.parse(saved) : undefined);
  return hasFieldsOf(last, next) ? last : undefined;
}

export function keepPots(queryKey: readonly string[], value: unknown) {
  localStorage.setItem(`budget.last.${queryKey.join('.')}`, JSON.stringify(value));
}
