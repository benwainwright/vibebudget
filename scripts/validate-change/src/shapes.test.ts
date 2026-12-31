import { describe, expect, it } from 'bun:test';
import { isListOf, isRecord, isText, isTextList } from './shapes.ts';

describe('shapes read from outside', () => {
  it('knows an object from anything else', () => {
    expect(isRecord({ test: 'one.test.ts' })).toBe(true);
    expect(isRecord(null)).toBe(false);
    expect(isRecord('one.test.ts')).toBe(false);
  });

  it('checks every item of a list', () => {
    expect(isTextList(['one', 'two'])).toBe(true);
    expect(isTextList(['one', 2])).toBe(false);
    expect(isListOf('one', isText)).toBe(false);
  });
});
