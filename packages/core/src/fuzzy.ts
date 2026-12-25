const squash = (text: string) => text.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, '');

const CHARACTERS_PER_TYPO = 4;

export const allowedTypos = (length: number) => Math.floor((length - 1) / CHARACTERS_PER_TYPO);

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
    (above.at(column) as number) + 1,
    left + 1,
    (above.at(column - 1) as number) + (isSame ? 0 : 1),
    isSwapped ? (twoAbove.at(column - SWAP) as number) + 1 : Infinity,
  );
}

export function substringDistance(haystack: string, needle: string): number {
  let twoAbove: number[] = [];
  let above = Array.from({ length: haystack.length + 1 }, () => 0);
  for (let row = 1; row <= needle.length; row++) {
    const costs = [row];
    for (let column = 1; column <= haystack.length; column++) {
      costs.push(editCost({ haystack, needle, column, row, above, twoAbove, left: costs.at(-1) as number }));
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
  return text.includes(target) || substringDistance(text, target) <= allowedTypos(target.length);
}
