/** Letters and digits only, so "LONDIS-1234 LDN" and "londis" line up. */
const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const CHARACTERS_PER_TYPO = 4;

/**
 * Typos allowed in a fuzzy match: none up to four characters, then one more
 * for each four after. A short word with a typo turns up inside too many
 * others, as "dilf" would in "Piccadilly".
 */
export const allowedTypos = (length: number) => Math.floor((length - 1) / CHARACTERS_PER_TYPO);

/** How many characters a swap of two neighbours takes in. */
const SWAP = 2;

/**
 * The fewest edits (insert, delete or change a character, or swap two
 * neighbours) that turn `needle` into some run of characters inside `haystack`.
 */
export function substringDistance(haystack: string, needle: string): number {
  let before: number[] = [];
  let previous = new Array<number>(haystack.length + 1).fill(0);
  for (let i = 1; i <= needle.length; i++) {
    const current = [i];
    for (let j = 1; j <= haystack.length; j++) {
      const change = needle[i - 1] === haystack[j - 1] ? 0 : 1;
      const swapped = i > 1 && j > 1 && needle[i - 1] === haystack[j - SWAP] && needle[i - SWAP] === haystack[j - 1];
      current[j] = Math.min(
        (previous[j] as number) + 1,
        (current[j - 1] as number) + 1,
        (previous[j - 1] as number) + change,
        swapped ? (before[j - SWAP] as number) + 1 : Infinity,
      );
    }
    before = previous;
    previous = current;
  }
  return Math.min(...previous);
}

/**
 * True when `needle` appears in `haystack`, ignoring case, spacing and
 * punctuation, and allowing a few typos in longer words. A `needle` that's
 * nothing but punctuation or emoji has to appear as it is.
 */
export function fuzzyIncludes(haystack: string, needle: string): boolean {
  const target = squash(needle);
  if (target === '') return haystack.toLowerCase().includes(needle.toLowerCase());
  const text = squash(haystack);
  if (text.includes(target)) return true;
  return substringDistance(text, target) <= allowedTypos(target.length);
}
