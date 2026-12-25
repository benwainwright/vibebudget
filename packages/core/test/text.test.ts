import { expect, it } from 'vitest';
import { hasText } from '#src/text.ts';

it('has text only when there is something in it', () => {
  expect(['Rent', '0', ' ', '', null, undefined].map((value) => hasText(value))).toEqual([true, true, true, false, false, false]);
});
