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

export const yearOf = (date: IsoDate | Month): string => date.slice(0, YEAR_DIGITS);

export const monthNumberOf = (date: IsoDate | Month): number => Number(date.slice(YEAR_DIGITS + 1, MONTH_LENGTH));

export const datePartOf = (timestamp: string): IsoDate => timestamp.slice(0, ISO_DATE_LENGTH);

export const utcDateOf = (date: Date): IsoDate => datePartOf(date.toISOString());

export const addDays = (date: IsoDate, days: number): IsoDate => utcDateOf(new Date(Date.parse(date) + days * MS_PER_DAY));

export const daysBetween = (from: IsoDate, to: IsoDate): number => (Date.parse(to) - Date.parse(from)) / MS_PER_DAY;

export function addMonthsToDate(date: IsoDate, months: number): IsoDate {
  const month = addMonths(monthOf(date), months);
  const sameDay = `${month}-${dayPartOf(date)}`;
  const last = lastDayOf(month);
  return sameDay < last ? sameDay : last;
}

export const twoDigits = (value: number | string): string => String(value).padStart(MONTH_AND_DAY_DIGITS, '0');

export function currentMonth(now: Date = new Date()): Month {
  return monthOf(toIsoDate(now));
}

export const APP_TIME_ZONE = 'Europe/London';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export function toIsoDate(date: Date): IsoDate {
  return dayFormat.format(date);
}

function parts(month: Month): [number, number] {
  const match = MONTH.exec(month);
  if (!match) {
    throw new Error(`Invalid month: "${month}"`);
  }
  return [Number(match[1]), Number(match[2])];
}

export function addMonths(month: Month, delta: number): Month {
  const [year, monthNumber] = parts(month);
  const index = year * MONTHS_PER_YEAR + (monthNumber - 1) + delta;
  const nextYear = Math.floor(index / MONTHS_PER_YEAR);
  const nextMonth = (index % MONTHS_PER_YEAR) + 1;
  return `${String(nextYear).padStart(YEAR_DIGITS, '0')}-${twoDigits(nextMonth)}`;
}

export function monthsBetween(from: Month, to: Month): number {
  const [fromYear, fromMonth] = parts(from);
  const [toYear, toMonth] = parts(to);
  return (toYear - fromYear) * MONTHS_PER_YEAR + toMonth - fromMonth;
}

export function lastDayOf(month: Month): IsoDate {
  const [year, monthNumber] = parts(month);
  return `${month}-${twoDigits(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate())}`;
}

export function monthRange(start: Month, end: Month): Month[] {
  const months: Month[] = [];
  for (let month = start; month <= end; month = addMonths(month, 1)) {
    months.push(month);
  }
  return months;
}

export function formatMonth(month: Month, locale = 'en-GB'): string {
  const [year, monthNumber] = parts(month);
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, monthNumber - 1, 1)),
  );
}
