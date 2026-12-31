import type { Dashboard, ToCategorise } from '@budget/core';

export function toCategorise({ toCategorise: waiting, recent }: Pick<Dashboard, 'toCategorise' | 'recent'>): ToCategorise[] {
  const others = recent
    .filter((candidate) => candidate.categoryId === null && waiting.every((item) => item.key !== candidate.id))
    .map((other) => ({ ...other, key: other.id, pending: other.pending === true }));
  return [...waiting, ...others];
}

export function findNextToCategorise(list: readonly ToCategorise[], item: ToCategorise): ToCategorise | undefined {
  const rest = list.filter((other) => other !== item);
  return rest.at(list.indexOf(item)) ?? rest[0];
}
