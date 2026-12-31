import { requirePresent } from './lookup.ts';
const squash = (text: string) => text.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, '');

const CHARACTERS_PER_TYPO = 4;

export const computeAllowedTypos = (length: number) => Math.floor((length - 1) / CHARACTERS_PER_TYPO);

const SWAP = 2;

interface EditCostInput {
  haystack: string;
  needle: string;
  column: number;
  row: number;
  above: readonly number[];
  twoAbove: readonly number[];
  left: number;
}

function editCost({ haystack, needle, column, row, above, twoAbove, left }: EditCostInput): number {
  const isSame = needle[row - 1] === haystack[column - 1];
  const isSwapped = row > 1 && column > 1 && needle[row - 1] === haystack[column - SWAP] && needle[row - SWAP] === haystack[column - 1];
  return Math.min(
    requirePresent(above.at(column)) + 1,
    left + 1,
    requirePresent(above.at(column - 1)) + (isSame ? 0 : 1),
    isSwapped ? requirePresent(twoAbove.at(column - SWAP)) + 1 : Infinity,
  );
}

export function computeSubstringDistance(haystack: string, needle: string): number {
  let twoAbove: number[] = [];
  let above = Array.from({ length: haystack.length + 1 }, () => 0);
  for (let row = 1; row <= needle.length; row++) {
    const costs = [row];
    for (let column = 1; column <= haystack.length; column++) {
      const left = requirePresent(costs.at(-1));
      costs.push(editCost({ haystack, needle, column, row, above, twoAbove, left }));
    }
    twoAbove = above;
    above = costs;
  }
  return Math.min(...above);
}

export function hasSimilarText(haystack: string, needle: string): boolean {
  const target = squash(needle);
  if (target === '') {
    return haystack.toLowerCase().includes(needle.toLowerCase());
  }
  const text = squash(haystack);
  return text.includes(target) || computeSubstringDistance(text, target) <= computeAllowedTypos(target.length);
}
