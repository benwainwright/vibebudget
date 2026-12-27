import { MONTHS_PER_YEAR, MS_PER_DAY } from './units.ts';

export type Month = string;

export type IsoDate = string;

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const MONTH_LENGTH = 7;

const DAY_START = MONTH_LENGTH + 1;
const ISO_DATE_LENGTH = 10;
const YEAR_DIGITS = 4;
const MONTH_AND_DAY_DIGITS = 2;

export function isMonth(value: string): boolean {
  return MONTH.test(value);
}

export function isIsoDate(value: string): boolean {
  return DATE.test(value) && dayOfMonth(value) <= dayOfMonth(lastDayOf(monthOf(value)));
}

export function monthOf(date: IsoDate): Month {
  return date.slice(0, MONTH_LENGTH);
}

export const dayOfMonth = (date: IsoDate): number => Number(date.slice(DAY_START));

export const dayPartOf = (date: IsoDate): string => date.slice(DAY_START);

export const yearOf = (date: string): string => date.slice(0, YEAR_DIGITS);

export const monthNumberOf = (date: string): number =>
  Number(date.slice(YEAR_DIGITS + 1, MONTH_LENGTH));

export const datePartOf = (timestamp: string): IsoDate => timestamp.slice(0, ISO_DATE_LENGTH);

export const utcDateOf = (date: Date): IsoDate => datePartOf(date.toISOString());

const datesByTime = new Map<number, IsoDate>();

function dateAt(time: number): IsoDate {
  const known = datesByTime.get(time);
  if (known !== undefined) {
    return known;
  }
  const date = utcDateOf(new Date(time));
  datesByTime.set(time, date);
  return date;
}

export const addDays = (date: IsoDate, days: number): IsoDate =>
  dateAt(Date.parse(date) + days * MS_PER_DAY);

export const daysBetween = (from: IsoDate, to: IsoDate): number =>
  (Date.parse(to) - Date.parse(from)) / MS_PER_DAY;

export function addMonthsToDate(date: IsoDate, months: number): IsoDate {
  const month = addMonths(monthOf(date), months);
  const sameDay = `${month}-${dayPartOf(date)}`;
  const last = lastDayOf(month);
  return sameDay < last ? sameDay : last;
}

export const twoDigits = (value: number | string): string =>
  String(value).padStart(MONTH_AND_DAY_DIGITS, '0');

export function currentMonth(now: Date = new Date()): Month {
  return monthOf(toIsoDate(now));
}

export const APP_TIME_ZONE = 'Europe/London';

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toIsoDate(date: Date): IsoDate {
  return dayFormat.format(date);
}

type MonthParts = readonly [year: number, monthNumber: number];

const partsByMonth = new Map<Month, MonthParts>();

function parts(month: Month): MonthParts {
  const known = partsByMonth.get(month);
  if (known) {
    return known;
  }
  const match = MONTH.exec(month);
  if (!match) {
    throw new Error(`Invalid month: "${month}"`);
  }
  const found: MonthParts = [Number(match[1]), Number(match[2])];
  partsByMonth.set(month, found);
  return found;
}

const monthsByIndex = new Map<number, Month>();

function monthAt(index: number): Month {
  const known = monthsByIndex.get(index);
  if (known !== undefined) {
    return known;
  }
  const year = Math.floor(index / MONTHS_PER_YEAR);
  const month = `${String(year).padStart(YEAR_DIGITS, '0')}-${twoDigits((index % MONTHS_PER_YEAR) + 1)}`;
  monthsByIndex.set(index, month);
  return month;
}

export function addMonths(month: Month, delta: number): Month {
  const [year, monthNumber] = parts(month);
  return monthAt(year * MONTHS_PER_YEAR + (monthNumber - 1) + delta);
}

export function monthsBetween(from: Month, to: Month): number {
  const [fromYear, fromMonth] = parts(from);
  const [toYear, toMonth] = parts(to);
  return (toYear - fromYear) * MONTHS_PER_YEAR + toMonth - fromMonth;
}

const lastDays = new Map<Month, IsoDate>();

export function lastDayOf(month: Month): IsoDate {
  const known = lastDays.get(month);
  if (known !== undefined) {
    return known;
  }
  const [year, monthNumber] = parts(month);
  const last = `${month}-${twoDigits(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate())}`;
  lastDays.set(month, last);
  return last;
}

export function monthRange(start: Month, end: Month): Month[] {
  const months: Month[] = [];
  for (let month = start; month <= end; month = addMonths(month, 1)) {
    months.push(month);
  }
  return months;
}

const monthFormat = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatMonth(month: Month): string {
  const [year, monthNumber] = parts(month);
  return monthFormat.format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}
