import { describe, expect, it } from 'vitest';
import { parseQuery } from '#src/query/parse.ts';

const messageFor = (text: string) => {
  const parsed = parseQuery(text);
  return parsed.ok ? null : parsed.error.message;
};

describe('the values a query compares with', () => {
  it('needs the whole of a date', () => {
    expect(messageFor('date = 2026-12-14')).toBeNull();
    expect(messageFor('date = 2026-12')).toBe(
      'Expected a date for date, like 2026-12-31 or last month',
    );
  });

  it('takes the first nine months with their zero, and no month nought', () => {
    expect(messageFor('month = 2026-06')).toBeNull();
    expect(messageFor('month = 2026-00')).toBe(
      'Expected a month for month, like 2026-12 or last month',
    );
  });

  it('takes a day of the month in one or two digits', () => {
    expect(messageFor('day = 7')).toBeNull();
    expect(messageFor('day = 07')).toBeNull();
    expect(messageFor('day = 007')).toBe('Expected a day of the month, 1 to 31');
  });
});
