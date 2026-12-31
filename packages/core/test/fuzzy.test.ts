import { describe, expect, it } from 'bun:test';
import { arePayeesAlike, hasSimilarText, pairDistance, computeSubstringDistance } from '#src/index.ts';

describe('fuzzy matching', () => {
  it('measures the edits to the closest run of characters', () => {
    expect(computeSubstringDistance('londis1234', 'londis')).toBe(0);
    expect(computeSubstringDistance('londs1234', 'londis')).toBe(1);
    expect(computeSubstringDistance('abc', 'xyz')).toBe(3);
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

describe('text that’s nearly right', () => {
  it('counts two letters swapped as one typo, but not two that only look it', () => {
    expect(hasSimilarText('netflix', 'nteflix')).toBe(true);
    expect(hasSimilarText('My Netflix', 'netfilx')).toBe(true);

    expect(hasSimilarText('netflix', 'ntaflix')).toBe(false);
    expect(hasSimilarText('netflix', 'aneflix')).toBe(false);

    expect(hasSimilarText('netflix', 'ntefilx')).toBe(false);

    expect(hasSimilarText('spotify', 'spotxfy')).toBe(true);
    expect(hasSimilarText('spotify', 'sbotyfi')).toBe(false);
  });

  it('pairs payees and amounts by how near they are', () => {
    const typed = { date: '2026-12-10', amount: -1000, payee: 'Tesco' };
    const far = (fields: Partial<typeof typed>) => pairDistance(typed, { ...typed, payee: 'Shell', ...fields });
    expect(far({})).toBe(0);
    expect(far({ amount: -1100 })).toBe(100);
    expect(far({ date: '2026-12-12' })).toBe(200);
    expect(far({ date: '2026-12-08' })).toBe(200);
    expect(arePayeesAlike('Tesco', '')).toBe(false);
    expect(arePayeesAlike('Tesco', 'te')).toBe(false);
    expect(arePayeesAlike('TfL', 'TFL TRAVEL')).toBe(true);

    expect(arePayeesAlike('Go Ape', 'GO SPORT')).toBe(false);
  });
});
