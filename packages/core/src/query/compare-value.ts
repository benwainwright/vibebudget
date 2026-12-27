import { required, valueFor, valueIfKnown } from '#src/lookup.ts';
import type { Minor } from '#src/money.ts';
import type { IsoDate, Month } from '#src/month.ts';
import { LONGEST_MONTH_DAYS, PENCE_DIGITS, PENCE_PER_POUND } from '#src/units.ts';
import {
  lower,
  QUERY_FIELDS,
  type QueryField,
  type QueryFieldKind,
  type QueryToken,
} from './language.ts';
import type { QueryValue } from './nodes.ts';
import { ParseError } from './parse-error.ts';

function readMoney(text: string): Minor | null {
  const match = /^£?(\d[\d,]*)(?:\.(\d{1,2})$|$)/.exec(text);
  return match
    ? Number(required(match[1]).replaceAll(',', '')) * PENCE_PER_POUND +
        Number((match[2] ?? '0').padEnd(PENCE_DIGITS, '0'))
    : null;
}

function readDate(text: string): IsoDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? text : null;
}

const readMonth = (text: string): Month | null =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(text) ? text : null;

function readDay(text: string): number | null {
  const day = /^\d{1,2}$/.test(text) ? Number(text) : 0;
  return day >= 1 && day <= LONGEST_MONTH_DAYS ? day : null;
}

const readDirection = (text: string): string | null =>
  ['in', 'out'].includes(lower(text)) ? lower(text) : null;

const FLAGS: Partial<Record<string, boolean>> = { yes: true, true: true, no: false, false: false };

const readFlag = (text: string): boolean | null => valueIfKnown(FLAGS, lower(text)) ?? null;

interface ValueReader {
  read: (text: string) => QueryValue | null;
  expected: (field: QueryField) => string;
}

const READERS: Record<QueryFieldKind, ValueReader> = {
  text: { read: String, expected: String },
  money: { read: readMoney, expected: (field) => `an amount for ${field}, like 12.50` },
  date: {
    read: readDate,
    expected: (field) => `a date for ${field}, like 2026-12-31 or last month`,
  },
  month: {
    read: readMonth,
    expected: (field) => `a month for ${field}, like 2026-12 or last month`,
  },
  day: { read: readDay, expected: () => 'a day of the month, 1 to 31' },
  direction: { read: readDirection, expected: () => 'in or out' },
  flag: { read: readFlag, expected: (field) => `yes or no for ${field}` },
};

export function compareValue(field: QueryField, { value, start, end }: QueryToken): QueryValue {
  const { kind } = valueFor(QUERY_FIELDS, field);
  const { read, expected } = valueFor(READERS, kind);
  const result = read(value);
  if (result === null) {
    throw new ParseError({ message: `Expected ${expected(field)}`, start, end });
  }
  return result;
}
