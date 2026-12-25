import { addDays, toIsoDate, utcDateOf, type IsoDate } from '../month.ts';
import { DAYS_PER_WEEK, MS_PER_SECOND } from '../units.ts';

type Unit = 'day' | 'week' | 'month' | 'year';

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

export const LONGEST_RELATIVE_WORDS = 3;

const numberOf = (word: string | undefined): number | null =>
  word === undefined ? null : /^\d{1,3}$/.test(word) && Number(word) > 0 ? Number(word) : (NUMBER_WORDS[word] ?? null);

const unitOf = (word: string | undefined): Unit | null => (/^(day|week|month|year)s?$/.exec(word ?? '')?.[1] as Unit | undefined) ?? null;

const plural = (count: number, unit: Unit) => `${String(count)} ${unit}${count === 1 ? '' : 's'}`;

export function readRelative(words: readonly string[]): { used: number; phrase: string } | null {
  const [first, second, third] = words;
  const count = numberOf(second);
  if ((first === 'last' || first === 'next') && count !== null && unitOf(third)) {
    return { used: 3, phrase: `${first} ${plural(count, unitOf(third) as Unit)}` };
  }
  if (numberOf(first) !== null && unitOf(second) && third === 'ago') {
    return { used: 3, phrase: `${plural(numberOf(first) as number, unitOf(second) as Unit)} ago` };
  }
  if ((first === 'this' || first === 'last' || first === 'next') && unitOf(second)) {
    return { used: 2, phrase: `${first} ${String(unitOf(second))}` };
  }
  if (first === 'today' || first === 'yesterday' || first === 'tomorrow') return { used: 1, phrase: first };
  return null;
}

export function startsRelative(words: readonly string[]): boolean {
  const [first, second] = words;
  if (words.length === 1) return ['this', 'last', 'next'].includes(first as string) || numberOf(first) !== null;
  if (words.length === LONGEST_RELATIVE_WORDS - 1) {
    return ((first === 'last' || first === 'next') && numberOf(second) !== null) || (numberOf(first) !== null && unitOf(second) !== null);
  }
  return words.length === 0;
}

export const RELATIVE_DATES = [
  'today',
  'yesterday',
  'tomorrow',
  'this week',
  'last week',
  'next week',
  'this month',
  'last month',
  'next month',
  'this year',
  'last year',
  'last 7 days',
  'last 3 months',
  'last 12 months',
] as const;

export const isRelative = (value: string) => !/^\d/.test(value) || / ago$/.test(value);

const day = (date: IsoDate) => new Date(`${date}T00:00:00Z`);
const daysSinceMonday = (date: Date): number => (date.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;

function startOf(today: IsoDate, unit: Unit, by: number): Date {
  const date = day(today);
  if (unit === 'day') date.setUTCDate(date.getUTCDate() + by);
  if (unit === 'week') date.setUTCDate(date.getUTCDate() - daysSinceMonday(date) + DAYS_PER_WEEK * by);
  if (unit === 'month') date.setUTCFullYear(date.getUTCFullYear(), date.getUTCMonth() + by, 1);
  if (unit === 'year') date.setUTCFullYear(date.getUTCFullYear() + by, 0, 1);
  return date;
}

function span(today: IsoDate, unit: Unit, from: number, to: number): { from: IsoDate; to: IsoDate } {
  return { from: utcDateOf(startOf(today, unit, from)), to: addDays(utcDateOf(startOf(today, unit, to)), -1) };
}

const DAYS_FROM_TODAY: Record<string, number> = { today: 0, yesterday: -1, tomorrow: 1 };
const UNITS_FROM_THIS: Record<string, number> = { this: 0, last: -1, next: 1 };

function relativeRange([first = '', second, third]: readonly string[], today: IsoDate): { from: IsoDate; to: IsoDate } {
  const days = DAYS_FROM_TODAY[first];
  if (days !== undefined) return span(today, 'day', days, days + 1);
  if (third === 'ago') return span(today, unitOf(second) as Unit, -Number(first), -Number(first) + 1);
  if (third !== undefined) {
    const count = Number(second);
    return first === 'last' ? span(today, unitOf(third) as Unit, -count, 0) : span(today, unitOf(third) as Unit, 1, count + 1);
  }
  const by = UNITS_FROM_THIS[first] as number;
  return span(today, unitOf(second) as Unit, by, by + 1);
}

const ranges = new Map<string, { from: IsoDate; to: IsoDate }>();

export function dateRange(value: string, today: IsoDate): { from: IsoDate; to: IsoDate } {
  if (!isRelative(value)) return { from: value, to: value };
  const key = `${today} ${value}`;
  const known = ranges.get(key);
  if (known) return known;
  const range = relativeRange(value.split(' '), today);
  ranges.set(key, range);
  return range;
}

let todayCache = { at: 0, date: '' };

export function currentDay(now = Date.now()): IsoDate {
  const second = Math.floor(now / MS_PER_SECOND);
  if (second !== todayCache.at) todayCache = { at: second, date: toIsoDate(new Date(now)) };
  return todayCache.date;
}
