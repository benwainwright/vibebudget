import { expect, it } from 'vitest';
import { describeOverspent, hasText } from '#src/text.ts';

it('has text only when there is something in it', () => {
  expect(['Rent', '0', ' ', '', null, undefined].map((value) => hasText(value))).toEqual([
    true,
    true,
    true,
    false,
    false,
    false,
  ]);
});

it('names one overspent category, and counts several', () => {
  expect(describeOverspent(['Food'])).toBe('Food is overspent');
  expect(describeOverspent(['Food', 'Fun'])).toBe('2 categories are overspent');
});
