/** Letters and digits only, so "LONDIS-1234 LDN" and "londis" line up. */
const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Typos allowed in a fuzzy match: none up to four characters, then one more
 * for each four after. A short word with a typo turns up inside too many
 * others, as "dilf" would in "Piccadilly".
 */
export const allowedTypos = (length: number) => Math.floor((length - 1) / 4);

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
      let best = Math.min((previous[j] as number) + 1, (current[j - 1] as number) + 1, (previous[j - 1] as number) + change);
      if (i > 1 && j > 1 && needle[i - 1] === haystack[j - 2] && needle[i - 2] === haystack[j - 1]) {
        best = Math.min(best, (before[j - 2] as number) + 1);
      }
      current[j] = best;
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
