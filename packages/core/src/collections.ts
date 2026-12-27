import type { Minor } from './money.ts';

export function addToTotal<Key>({
  totals,
  key,
  amount,
}: {
  totals: Map<Key, Minor>;
  key: Key;
  amount: Minor;
}): void {
  totals.set(key, (totals.get(key) ?? 0) + amount);
}

export function groupBy<Item, Key>(
  items: readonly Item[],
  keyOf: (item: Item) => Key,
): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) {
      group.push(item);
    } else {
      groups.set(key, [item]);
    }
  }
  return groups;
}

export const inTextOrder = (first: string, second: string): number => first.localeCompare(second);

export const firstDifference = (...differences: readonly number[]): number =>
  differences.find((difference) => difference !== 0) ?? 0;
