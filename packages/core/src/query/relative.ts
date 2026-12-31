import { requirePresent, findValueIfKnown } from '#src/lookup.ts';
import { addDays, toIsoDate, getUtcDateOf, type IsoDate } from '#src/month.ts';
import { DAYS_PER_WEEK, MS_PER_SECOND } from '#src/units.ts';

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

function parseNumber(word = ''): number | null {
  const number = /^\d{1,3}$/.test(word) ? Number(word) : findValueIfKnown(NUMBER_WORDS, word);
  return number === undefined || number === 0 ? null : number;
}

const UNITS: Record<string, Unit> = {
  day: 'day',
  days: 'day',
  week: 'week',
  weeks: 'week',
  month: 'month',
  months: 'month',
  year: 'year',
  years: 'year',
};

const findUnitOf = (word = ''): Unit | null => findValueIfKnown(UNITS, word) ?? null;

const formatPlural = (count: number, unit: Unit) => `${String(count)} ${unit}${count === 1 ? '' : 's'}`;

interface RelativePhrase {
  used: number;
  phrase: string;
}

const isLastOrNext = (word: string | undefined): word is 'last' | 'next' => word === 'last' || word === 'next';

function readSeveral([first, second, third]: readonly string[]): RelativePhrase | null {
  const [count, unit] = [parseNumber(second), findUnitOf(third)];
  return count !== null && unit !== null && isLastOrNext(first) ? { used: 3, phrase: `${first} ${formatPlural(count, unit)}` } : null;
}

function readAgo([first, second, third]: readonly string[]): RelativePhrase | null {
  const [count, unit] = [parseNumber(first), findUnitOf(second)];
  return count !== null && unit !== null && third === 'ago' ? { used: 3, phrase: `${formatPlural(count, unit)} ago` } : null;
}

function readPeriod([first, second]: readonly string[]): RelativePhrase | null {
  const unit = findUnitOf(second);
  return unit !== null && (first === 'this' || isLastOrNext(first)) ? { used: 2, phrase: `${first} ${unit}` } : null;
}

const readDay = ([first]: readonly string[]): RelativePhrase | null =>
  first === 'today' || first === 'yesterday' || first === 'tomorrow' ? { used: 1, phrase: first } : null;

export const readRelative = (words: readonly string[]): RelativePhrase | null =>
  readSeveral(words) ?? readAgo(words) ?? readPeriod(words) ?? readDay(words);

export function canStartRelative(words: readonly string[]): boolean {
  const [first, second] = words;
  if (words.length === 1) {
    return ['this', 'last', 'next'].includes(requirePresent(first)) || parseNumber(first) !== null;
  }
  if (words.length === LONGEST_RELATIVE_WORDS - 1) {
    return (isLastOrNext(first) && parseNumber(second) !== null) || (parseNumber(first) !== null && findUnitOf(second) !== null);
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

export const isRelative = (value: string) => !/^\d/.test(value) || value.endsWith(' ago');

const toDay = (date: IsoDate) => new Date(`${date}T00:00:00Z`);

const computeDaysSinceMonday = (date: Date): number => (date.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;

function startOf({ today, unit, by }: { today: IsoDate; unit: Unit; by: number }): Date {
  const date = toDay(today);
  switch (unit) {
    case 'day': {
      date.setUTCDate(date.getUTCDate() + by);
      break;
    }
    case 'week': {
      date.setUTCDate(date.getUTCDate() - computeDaysSinceMonday(date) + DAYS_PER_WEEK * by);
      break;
    }
    case 'month': {
      date.setUTCFullYear(date.getUTCFullYear(), date.getUTCMonth() + by, 1);
      break;
    }
    case 'year': {
      date.setUTCFullYear(date.getUTCFullYear() + by, 0, 1);
    }
  }
  return date;
}

function buildSpan({ today, unit, from, to }: { today: IsoDate; unit: Unit; from: number; to: number }): { from: IsoDate; to: IsoDate } {
  return { from: getUtcDateOf(startOf({ today, unit, by: from })), to: addDays(getUtcDateOf(startOf({ today, unit, by: to })), -1) };
}

const DAYS_FROM_TODAY: Record<string, number> = { today: 0, yesterday: -1, tomorrow: 1 };
const UNITS_FROM_THIS: Record<string, number> = { this: 0, last: -1, next: 1 };

function findRelativeRange(words: readonly string[], today: IsoDate): { from: IsoDate; to: IsoDate } {
  const [, second, third] = words;
  const first = requirePresent(words[0]);
  const days = findValueIfKnown(DAYS_FROM_TODAY, first);
  if (days !== undefined) {
    return buildSpan({ today, unit: 'day', from: days, to: days + 1 });
  }
  if (third === 'ago') {
    return buildSpan({ today, unit: requirePresent(findUnitOf(second)), from: -Number(first), to: -Number(first) + 1 });
  }
  if (third !== undefined) {
    const count = Number(second);
    return buildSpan(
      first === 'last'
        ? { today, unit: requirePresent(findUnitOf(third)), from: -count, to: 0 }
        : { today, unit: requirePresent(findUnitOf(third)), from: 1, to: count + 1 },
    );
  }
  const by = requirePresent(findValueIfKnown(UNITS_FROM_THIS, first));
  return buildSpan({ today, unit: requirePresent(findUnitOf(second)), from: by, to: by + 1 });
}

const ranges = new Map<string, { from: IsoDate; to: IsoDate }>();

export function findDateRange(value: string, today: IsoDate): { from: IsoDate; to: IsoDate } {
  if (!isRelative(value)) {
    return { from: value, to: value };
  }
  const key = `${today} ${value}`;
  const known = ranges.get(key);
  if (known) {
    return known;
  }
  const range = findRelativeRange(value.split(' '), today);
  ranges.set(key, range);
  return range;
}

const todayCache = { at: 0, date: '' };

export function getCurrentDay(now = Date.now()): IsoDate {
  const second = Math.floor(now / MS_PER_SECOND);
  if (second !== todayCache.at) {
    Object.assign(todayCache, { at: second, date: toIsoDate(new Date(now)) });
  }
  return todayCache.date;
}
