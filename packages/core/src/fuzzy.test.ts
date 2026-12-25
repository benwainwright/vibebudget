import { describe, expect, it } from 'vitest';
import { hasSimilarText, substringDistance } from './index.ts';

describe('fuzzy matching', () => {
  it('measures the edits to the closest run of characters', () => {
    expect(substringDistance('londis1234', 'londis')).toBe(0);
    expect(substringDistance('londs1234', 'londis')).toBe(1);
    expect(substringDistance('abc', 'xyz')).toBe(3);
  });

  it('ignores case, spacing and punctuation, and allows typos in longer words', () => {
    expect(hasSimilarText('LONDIS-1234 LDN', 'londis')).toBe(true);
    expect(hasSimilarText('Tesco Express', 'tescoexpress')).toBe(true);
    expect(hasSimilarText('NETFLX.COM', 'netflix')).toBe(true);
    expect(hasSimilarText('SAINSBURYS', 'sainsbury’s')).toBe(true);
    expect(hasSimilarText('foo bar', 'fob')).toBe(false);
    expect(hasSimilarText('Archies - Piccadilly', 'Dilf')).toBe(false);
    expect(hasSimilarText('Archies - Piccadilly', 'Picadilly')).toBe(true);

    expect(hasSimilarText('Sam 🍕', '🍕')).toBe(true);
    expect(hasSimilarText('Tesco', '🍕')).toBe(false);
    expect(hasSimilarText('Marks & Spencer', '&')).toBe(true);
    expect(hasSimilarText('Tesco', '&')).toBe(false);
    expect(hasSimilarText('NOW TV', 'nowtw')).toBe(true);
    expect(hasSimilarText('Amazon', 'netflix')).toBe(false);
  });
});
