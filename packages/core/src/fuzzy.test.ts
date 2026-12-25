import { describe, expect, it } from 'vitest';
import { fuzzyIncludes, substringDistance } from './index.ts';

describe('fuzzy matching', () => {
  it('measures the edits to the closest run of characters', () => {
    expect(substringDistance('londis1234', 'londis')).toBe(0);
    expect(substringDistance('londs1234', 'londis')).toBe(1);
    expect(substringDistance('abc', 'xyz')).toBe(3);
  });

  it('ignores case, spacing and punctuation, and allows typos in longer words', () => {
    expect(fuzzyIncludes('LONDIS-1234 LDN', 'londis')).toBe(true);
    expect(fuzzyIncludes('Tesco Express', 'tescoexpress')).toBe(true);
    expect(fuzzyIncludes('NETFLX.COM', 'netflix')).toBe(true);
    expect(fuzzyIncludes('SAINSBURYS', 'sainsbury’s')).toBe(true);
    expect(fuzzyIncludes('foo bar', 'fob')).toBe(false);
    expect(fuzzyIncludes('Archies - Piccadilly', 'Dilf')).toBe(false);
    expect(fuzzyIncludes('Archies - Piccadilly', 'Picadilly')).toBe(true);
    // Only punctuation or emoji to go on: it has to be there.
    expect(fuzzyIncludes('Sam 🍕', '🍕')).toBe(true);
    expect(fuzzyIncludes('Tesco', '🍕')).toBe(false);
    expect(fuzzyIncludes('Marks & Spencer', '&')).toBe(true);
    expect(fuzzyIncludes('Tesco', '&')).toBe(false);
    expect(fuzzyIncludes('NOW TV', 'nowtw')).toBe(true);
    expect(fuzzyIncludes('Amazon', 'netflix')).toBe(false);
  });
});
