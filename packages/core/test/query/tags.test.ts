import { describe, expect, it } from 'vitest';
import {
  MAX_TAGS,
  newTransactionSchema,
  normaliseTag,
  tagSchema,
  tagsSchema,
  transactionQuerySchema,
  updateTransactionSchema,
} from '#src/index.ts';

describe('tags', () => {
  it('tidies tags so the same tag is always written the same way', () => {
    expect(normaliseTag('  #Holiday   2027 ')).toBe('holiday 2027');
    expect(tagSchema.parse('##Work')).toBe('work');
    expect(tagSchema.safeParse('  # ').success).toBe(false);
    expect(tagSchema.safeParse('x'.repeat(41)).success).toBe(false);
  });

  it('drops repeated tags and limits how many there are', () => {
    expect(tagsSchema.parse(['Food', 'food', ' FOOD', 'gifts'])).toEqual(['food', 'gifts']);
    expect(
      tagsSchema.safeParse(
        Array.from({ length: MAX_TAGS + 1 }, (_item, index) => `tag ${String(index)}`),
      ).success,
    ).toBe(false);
  });

  it('gives new transactions an empty note and no tags, and lets them be changed', () => {
    const created = newTransactionSchema.parse({
      accountId: 'a',
      date: '2026-12-01',
      amount: -100,
    });
    expect(created).toMatchObject({ note: '', tags: [] });
    expect(
      updateTransactionSchema.parse({ note: '  Paid back by Sam ', tags: ['Shared'] }),
    ).toEqual({
      note: 'Paid back by Sam',
      tags: ['shared'],
    });
    expect(updateTransactionSchema.safeParse({ note: 'x'.repeat(2001) }).success).toBe(false);
    expect(transactionQuerySchema.parse({ tag: '#Shared' })).toEqual({ tag: 'shared' });
  });
});
