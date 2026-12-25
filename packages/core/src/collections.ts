import type { Minor } from './money.ts';

/** Adds an amount to the running total kept under a key, starting from nothing. */
export function addToTotal<Key>(totals: Map<Key, Minor>, key: Key, amount: Minor): void {
  totals.set(key, (totals.get(key) ?? 0) + amount);
}

/** Items by the key each is given, both in the order they come. */
export function groupBy<Item, Key>(items: readonly Item[], keyOf: (item: Item) => Key): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
