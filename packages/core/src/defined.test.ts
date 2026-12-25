import { describe, expect, it } from 'vitest';
import { definedOnly } from './defined.ts';

describe('definedOnly', () => {
  it('drops what has no value, and keeps nulls and other empty values', () => {
    const kept = definedOnly({ missing: undefined, none: null, empty: '', zero: 0, off: false });
    expect(Object.entries(kept)).toEqual([
      ['none', null],
      ['empty', ''],
      ['zero', 0],
      ['off', false],
    ]);
  });
});
