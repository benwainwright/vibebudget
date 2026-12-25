import { allowedTypos } from './fuzzy.ts';

/**
 * What card terminals and banks put around a shop's name, which says nothing
 * about which shop it is: payment companies' prefixes, company endings, and
 * places.
 */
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

/**
 * A payee's name reduced to what tells it apart: lower case, without
 * terminal prefixes, reference numbers, punctuation or words like "Ltd", so
 * "SQ *FOX & HOUND LTD 4471" and "Fox and Hound" become "foxhound".
 */
export function similarityKey(name: string): string {
  return (
    name
      .replace(PREFIXES, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/['’]/g, '')
      .split(/[^\p{L}\p{N}]+/u)
      // Numbers are references and branch numbers, not names; so are words of one letter.
      .filter((word) => word.length > 1 && !/\d/.test(word) && !NOISE.has(word))
      .join('')
  );
}

/** Keys shorter than this have to match exactly. */
const MIN_LOOSE_LENGTH = 4;

/**
 * True when two keys look like one payee: the same, one the start of the
 * other ("tesco" and "tescoexpress"), or a typo or two apart. Short keys
 * have to match exactly, as short names turn up inside too many others.
 */
function alike(a: string, b: string): boolean {
  if (a === b) return a.length > 0;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < MIN_LOOSE_LENGTH) return false;
  if (long.startsWith(short)) return true;
  if (long.length - short.length > allowedTypos(short.length)) return false;
  return editDistance(long, short) <= allowedTypos(short.length);
}

/** The fewest characters to add, take away or change to turn one into the other. */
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

/** Names that were said not to be the same, as `notSame` keeps them. */
export const pairKey = (a: string, b: string) => JSON.stringify(a < b ? [a, b] : [b, a]);

/**
 * Payees that look like one payee under several names, to merge. Each group
 * comes most used first; the groups come with the most transactions first.
 * Two names said not to be the same are never put together by themselves,
 * though another name like both can still join them.
 */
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
