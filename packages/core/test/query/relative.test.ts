import { describe, expect, it } from 'vitest';
import {
  completeQuery,
  dateBounds,
  dateRange,
  highlightQuery,
  isQueryMatch,
  parseQuery,
  type QueryNode,
  type Searchable,
  toIsoDate,
} from '#src/index.ts';
import { canStartRelative, currentDay, readRelative } from '#src/query/relative.ts';

const today = '2026-12-18';
const names = { accounts: new Map(), categories: new Map(), today };
const item = (date: string): Searchable => ({
  accountId: 'a',
  date,
  amount: -100,
  payee: 'Shop',
  memo: '',
});
const query = (text: string) => {
  const parsed = parseQuery(text);
  if (!parsed.ok) {
    throw new Error(parsed.error.message);
  }
  return parsed.query as QueryNode;
};
const matching = (text: string, dates: string[]) =>
  dates.filter((date) => isQueryMatch({ query: query(text), item: item(date), names }));
const range = (value: string) => dateRange(value, today);

describe('relative dates', () => {
  it('covers the days each one means, with weeks from Monday', () => {
    expect(range('2026-05-01')).toEqual({ from: '2026-05-01', to: '2026-05-01' });
    expect(range('today')).toEqual({ from: '2026-12-18', to: '2026-12-18' });
    expect(range('yesterday')).toEqual({ from: '2026-12-17', to: '2026-12-17' });
    expect(range('tomorrow')).toEqual({ from: '2026-12-19', to: '2026-12-19' });
    expect(range('this week')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(range('last week')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(range('next week')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(range('this month')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(range('last month')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(range('next month')).toEqual({ from: '2027-01-01', to: '2027-01-31' });
    expect(range('this year')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(range('last year')).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(range('last 3 days')).toEqual({ from: '2026-12-15', to: '2026-12-17' });
    expect(range('last 3 months')).toEqual({ from: '2026-09-01', to: '2026-11-30' });
    expect(range('next 2 weeks')).toEqual({ from: '2026-12-21', to: '2027-01-03' });
    expect(range('2 weeks ago')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(range('1 month ago')).toEqual({ from: '2026-11-01', to: '2026-11-30' });

    expect(range('last 3 months')).toBe(range('last 3 months'));

    expect(dateRange('last month', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });

    expect(dateRange('last week', '2026-12-20')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });

  it('reads words, numbers or a string, and says when they aren’t a date', () => {
    const value = (text: string) => (query(text) as { value: unknown }).value;
    expect(value('date >= last three days')).toBe('last 3 days');
    expect(value('date >= Last 1 Weeks')).toBe('last 1 week');
    expect(value('date = "Last  Week"')).toBe('last week');
    expect(value('date = 1 day ago')).toBe('1 day ago');
    expect(value('date < next twelve months')).toBe('next 12 months');
    expect(value('month = last month')).toBe('last month');
    expect(query('date in [today, last 2 months]')).toEqual({
      type: 'in',
      field: 'date',
      values: ['today', 'last 2 months'],
    });
    expect(query('date >= this week payee ~ x')).toMatchObject({
      type: 'and',
      right: { field: 'payee' },
    });
    for (const text of [
      'date = last',
      'date = "last"',
      'date = "last week ago"',
      'date = last 0 days',
      'date = this 3',
      'date = lately',
    ]) {
      expect({ text, isRead: parseQuery(text).ok }).toEqual({ text, isRead: false });
    }
    expect(readRelative([])).toBeNull();
    expect(canStartRelative([])).toBe(true);
    expect(canStartRelative(['last', '2', 'x'])).toBe(false);
  });

  it('matches what falls in, before or after the days it covers', () => {
    const dates = [
      '2026-11-30',
      '2026-12-01',
      '2026-12-13',
      '2026-12-14',
      '2026-12-18',
      '2026-12-20',
      '2026-12-21',
    ];
    expect(matching('date = this week', dates)).toEqual(['2026-12-14', '2026-12-18', '2026-12-20']);
    expect(matching('date != this week', dates)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-13',
      '2026-12-21',
    ]);
    expect(matching('date < this week', dates)).toEqual(['2026-11-30', '2026-12-01', '2026-12-13']);
    expect(matching('date <= this week', dates)).toEqual(dates.slice(0, 6));
    expect(matching('date > this week', dates)).toEqual(['2026-12-21']);
    expect(matching('date >= last 3 days', dates)).toEqual([
      '2026-12-18',
      '2026-12-20',
      '2026-12-21',
    ]);
    expect(matching('month = this month', dates)).toEqual(dates.slice(1));
    expect(matching('month = 2026-11', dates)).toEqual(['2026-11-30']);

    const noDay = { accounts: new Map(), categories: new Map() };
    const now = item(toIsoDate(new Date()));
    expect(isQueryMatch({ query: query('date = today'), item: now, names: noDay })).toBe(true);
    expect(isQueryMatch({ query: query('month = this month'), item: now, names: noDay })).toBe(
      true,
    );
    expect(currentDay(5000)).toBe('1970-01-01');
    expect(currentDay(5500)).toBe('1970-01-01');

    expect(dateBounds('date >= last week and date <= 2027-01-01')).toEqual({
      from: null,
      to: '2027-01-01',
    });
  });

  it('colours and completes a relative date as one value', () => {
    expect(highlightQuery('date >= last 3 months and x').map((piece) => piece.role)).toEqual([
      'field',
      'operator',
      'value',
      'value',
      'value',
      'keyword',
      'text',
    ]);
    expect(highlightQuery('date in [today, last week] x').map((piece) => piece.role)).toEqual([
      'field',
      'operator',
      'bracket',
      'value',
      'bracket',
      'value',
      'value',
      'bracket',
      'text',
    ]);
    expect(completeQuery('date >= last 3 mo', 17)).toMatchObject({
      expect: 'value',
      field: 'date',
      prefix: 'last 3 mo',
      from: 8,
      to: 17,
    });
    expect(completeQuery('date >= Last ', 13)).toMatchObject({
      expect: 'value',
      prefix: 'last ',
      from: 8,
      to: 13,
    });
    expect(completeQuery('date >= 2 weeks ', 16)).toMatchObject({
      expect: 'value',
      prefix: '2 weeks ',
      from: 8,
    });
    expect(completeQuery('date >= last week ', 18)).toMatchObject({ expect: 'next' });
    expect(completeQuery('date >= 2026-01-01 ', 19)).toMatchObject({ expect: 'next' });
    expect(completeQuery('payee = last ', 13)).toMatchObject({ expect: 'next' });
    expect(completeQuery('date in [last ', 14)).toMatchObject({
      expect: 'value',
      inList: true,
      prefix: 'last ',
      from: 9,
    });
  });
});

describe('words that could become a relative date', () => {
  it('need a number or a unit that fits the word before', () => {
    const unfinished = [
      ['last'],
      ['next'],
      ['this'],
      ['2'],
      ['two'],
      ['last', '2'],
      ['next', 'three'],
      ['2', 'weeks'],
      ['one', 'day'],
    ];
    const others = [
      ['tesco'],
      ['last', 'x'],
      ['last', 'week'],
      ['this', '2'],
      ['x', '2'],
      ['2', 'x'],
      ['x', 'weeks'],
      ['last', '2', 'weeks'],
    ];
    expect(unfinished.filter((words) => !canStartRelative(words))).toEqual([]);
    expect(others.filter((words) => canStartRelative(words))).toEqual([]);
  });
});
