import { requirePresent } from './lookup.ts';
import { computeFirstDifference } from '#src/collections.ts';
import { groupBy } from './collections.ts';
import { computeAllowedTypos } from './fuzzy.ts';
import { sum } from './money.ts';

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

export function normaliseForSimilarity(name: string): string {
  return name
    .replace(PREFIXES, '')
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replaceAll(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)

    .filter((word) => word.length > 1 && !/\d/.test(word) && !NOISE.has(word))
    .join('');
}

const MIN_LOOSE_LENGTH = 4;

function areAlike(first: string, second: string): boolean {
  if (first === second) {
    return first.length > 0;
  }
  const [short, long] = first.length <= second.length ? [first, second] : [second, first];
  if (short.length < MIN_LOOSE_LENGTH) {
    return false;
  }
  if (long.startsWith(short)) {
    return true;
  }
  if (long.length - short.length > computeAllowedTypos(short.length)) {
    return false;
  }
  return editDistance(long, short) <= computeAllowedTypos(short.length);
}

function editDistance(first: string, second: string): number {
  let above = Array.from({ length: second.length + 1 }, (_item, index) => index);
  for (let row = 1; row <= first.length; row++) {
    const costs = [row];
    for (let column = 1; column <= second.length; column++) {
      const change = first[row - 1] === second[column - 1] ? 0 : 1;
      const [added, removed, changed] = [
        requirePresent(above.at(column)),
        requirePresent(costs.at(-1)),
        requirePresent(above.at(column - 1)),
      ];
      costs.push(Math.min(added + 1, removed + 1, changed + change));
    }
    above = costs;
  }
  return requirePresent(above.at(-1));
}

export const pairKey = (first: string, second: string) => JSON.stringify(first < second ? [first, second] : [second, first]);

interface Counted {
  name: string;
  count: number;
}

function groupNumbers(payees: readonly Counted[], notSame: ReadonlySet<string>): number[] {
  const keyed = payees.map(({ name }, index) => ({ name, index, key: normaliseForSimilarity(name) }));
  let groups = keyed.map(({ index }) => index);
  for (const first of keyed) {
    const others = keyed.slice(first.index + 1);
    for (const second of others) {
      if (!areAlike(first.key, second.key) || notSame.has(pairKey(first.name, second.name))) {
        continue;
      }
      const [kept, joined] = [requirePresent(groups.at(first.index)), groups.at(second.index)];
      groups = groups.map((group) => (group === joined ? kept : group));
    }
  }
  return groups;
}

const compareMostUsedFirst = (first: Counted, second: Counted) =>
  computeFirstDifference(second.count - first.count, first.name.localeCompare(second.name));

const sumTotal = (group: readonly Counted[]) => sum(group.map(({ count }) => count));

export function listSimilarPayees<Value extends Counted>(payees: readonly Value[], notSame: ReadonlySet<string>): Value[][] {
  const numbers = groupNumbers(payees, notSame);
  const numbered = payees.map((payee, index) => ({ payee, number: requirePresent(numbers.at(index)) }));
  return Array.from(groupBy(numbered, ({ number }) => number).values(), (group) =>
    group.map(({ payee }) => payee).toSorted(compareMostUsedFirst),
  )
    .filter((group) => group.length > 1)
    .toSorted((first, second) =>
      computeFirstDifference(
        sumTotal(second) - sumTotal(first),
        requirePresent(first[0]).name.localeCompare(requirePresent(second[0]).name),
      ),
    );
}
