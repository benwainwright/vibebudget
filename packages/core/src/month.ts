import { MONTHS_PER_YEAR, MS_PER_DAY } from './units.ts';

/** A budget month in the form "YYYY-MM". */
export type Month = string;

/** A calendar date in the form "YYYY-MM-DD". */
export type IsoDate = string;

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** How many characters of a date are its month, "YYYY-MM". */
const MONTH_LENGTH = 7;
/** Where a date's day starts, after "YYYY-MM-". */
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

/** The day of the month a date is, from 1. */
export const dayOfMonth = (date: IsoDate): number => Number(date.slice(DAY_START));

/** A date's day as it's written, "DD", ready to go after a month. */
export const dayPartOf = (date: IsoDate): string => date.slice(DAY_START);

/** The calendar date of a moment that stands for a day in UTC, whatever the app's time zone. */
export const utcDateOf = (date: Date): IsoDate => date.toISOString().slice(0, ISO_DATE_LENGTH);

export const addDays = (date: IsoDate, days: number): IsoDate => utcDateOf(new Date(Date.parse(date) + days * MS_PER_DAY));

/** How many days on `to` is from `from`. */
export const daysBetween = (from: IsoDate, to: IsoDate): number => (Date.parse(to) - Date.parse(from)) / MS_PER_DAY;

/** The date so many months on. Month ends are clamped, so 31 Jan + 1 month is 28 Feb. */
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

/**
 * The time zone "today" is counted in. The app keeps a UK budget in pounds, so
 * a day starts at midnight in London, not at midnight UTC (an hour later in summer).
 */
export const APP_TIME_ZONE = 'Europe/London';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** The calendar date of a moment, in the app's time zone. */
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

/** How many months on `to` is from `from`. */
export function monthsBetween(from: Month, to: Month): number {
  const [fromYear, fromMonth] = parts(from);
  const [toYear, toMonth] = parts(to);
  return (toYear - fromYear) * MONTHS_PER_YEAR + toMonth - fromMonth;
}

/** The month's last day. */
export function lastDayOf(month: Month): IsoDate {
  const [year, monthNumber] = parts(month);
  return `${month}-${twoDigits(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate())}`;
}

/** Inclusive list of months from `start` to `end`. Empty if start > end. */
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
