import { type Dashboard, isPending, recentKey, type ToCategorise } from '@budget/core';

export function toCategorise({
  toCategorise: waiting,
  recent,
}: Pick<Dashboard, 'toCategorise' | 'recent'>): ToCategorise[] {
  const others = recent
    .filter(
      (candidate) =>
        candidate.categoryId === null && waiting.every((item) => item.key !== recentKey(candidate)),
    )
    .map((other) => ({
      ...other,
      key: recentKey(other),
      importId: isPending(other) ? other.importId : null,
    }));
  return [...waiting, ...others];
}

export function nextToCategorise(
  list: readonly ToCategorise[],
  item: ToCategorise,
): ToCategorise | undefined {
  const rest = list.filter((other) => other !== item);
  return rest.at(list.indexOf(item)) ?? rest[0];
}
