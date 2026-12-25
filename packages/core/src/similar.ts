import { allowedTypos } from './fuzzy.ts';

const PREFIXES = /^(sq|sumup|sum up|zettle|izettle|iz|pp|paypal|crv|sp|tst|ccbill|gc|dd)\s*[*_]+\s*/i;
const NOISE = new Set([
  'ltd',
  'limited',
  'plc',
  'llp',
  'inc',
  'co',
  'com',
  'uk',
  'gb',
  'gbr',
  'www',
  'the',
  'and',
  'london',
  'ldn',
  'store',
  'stores',
  'shop',
  'online',
  'payment',
  'payments',
  'card',
]);

export function similarityKey(name: string): string {
  return name
    .replace(PREFIXES, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !/\d/.test(word) && !NOISE.has(word))
    .join('');
}

const MIN_LOOSE_LENGTH = 4;

function alike(a: string, b: string): boolean {
  if (a === b) return a.length > 0;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < MIN_LOOSE_LENGTH) return false;
  if (long.startsWith(short)) return true;
  if (long.length - short.length > allowedTypos(short.length)) return false;
  return editDistance(long, short) <= allowedTypos(short.length);
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        (previous[j] as number) + 1,
        (current[j - 1] as number) + 1,
        (previous[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length] as number;
}

export const pairKey = (a: string, b: string) => JSON.stringify(a < b ? [a, b] : [b, a]);

export function similarPayees<T extends { name: string; count: number }>(
  payees: readonly T[],
  notSame: ReadonlySet<string> = new Set(),
): T[][] {
  const keys = payees.map((payee) => similarityKey(payee.name));
  const parent = payees.map((_, index) => index);
  const root = (index: number): number => {
    while (parent[index] !== index) index = parent[index] = parent[parent[index] as number] as number;
    return index;
  };
  for (let i = 0; i < payees.length; i++) {
    for (let j = i + 1; j < payees.length; j++) {
      if (!alike(keys[i] as string, keys[j] as string)) continue;
      if (notSame.has(pairKey((payees[i] as T).name, (payees[j] as T).name))) continue;
      parent[root(j)] = root(i);
    }
  }
  const groups = new Map<number, T[]>();
  payees.forEach((payee, index) => groups.set(root(index), [...(groups.get(root(index)) ?? []), payee]));
  const total = (group: T[]) => group.reduce((sum, payee) => sum + payee.count, 0);
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => [...group].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)))
    .sort((a, b) => total(b) - total(a) || (a[0] as T).name.localeCompare((b[0] as T).name));
}
