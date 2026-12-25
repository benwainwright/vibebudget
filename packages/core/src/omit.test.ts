import { describe, expect, it } from 'vitest';
import { omit } from './omit.ts';

describe('omit', () => {
  it('leaves out the keys it’s given and keeps the rest', () => {
    expect(omit({ id: 'a', name: 'Food', hidden: false }, ['id', 'hidden'])).toEqual({ name: 'Food' });
  });
});
