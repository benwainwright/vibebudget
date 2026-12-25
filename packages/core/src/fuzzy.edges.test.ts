import { describe, expect, it } from 'vitest';
import { fuzzyIncludes, pairDistance, payeesAlike } from './index.ts';

describe('text that’s nearly right', () => {
  it('counts two letters swapped as one typo, but not two that only look it', () => {
    expect(fuzzyIncludes('netflix', 'nteflix')).toBe(true);
    expect(fuzzyIncludes('My Netflix', 'netfilx')).toBe(true);
    expect(fuzzyIncludes('netflix', 'ntaflix')).toBe(false);
    expect(fuzzyIncludes('netflix', 'aneflix')).toBe(false);
    expect(fuzzyIncludes('netflix', 'ntefilx')).toBe(false);
    expect(fuzzyIncludes('spotify', 'spotxfy')).toBe(true);
    expect(fuzzyIncludes('spotify', 'sbotyfi')).toBe(false);
  });

  it('pairs payees and amounts by how near they are', () => {
    const typed = { date: '2026-12-10', amount: -1000, payee: 'Tesco' };
    const far = (fields: Partial<typeof typed>) => pairDistance(typed, { ...typed, payee: 'Shell', ...fields });
    expect(far({})).toBe(0);
    expect(far({ amount: -1100 })).toBe(100);
    expect(far({ date: '2026-12-12' })).toBe(200);
    expect(far({ date: '2026-12-08' })).toBe(200);
    expect(payeesAlike('Tesco', '')).toBe(false);
    expect(payeesAlike('Tesco', 'te')).toBe(false);
    expect(payeesAlike('TfL', 'TFL TRAVEL')).toBe(true);
    expect(payeesAlike('Go Ape', 'GO SPORT')).toBe(false);
  });
});
