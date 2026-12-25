import { describe, expect, it } from 'vitest';
import { hasSimilarText, pairDistance, arePayeesAlike } from './index.ts';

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
