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
  return DATE.test(value) && computeDayOfMonth(value) <= computeDayOfMonth(getLastDayOf(getMonthOf(value)));
}

export function getMonthOf(date: IsoDate): Month {
  return date.slice(0, MONTH_LENGTH);
}

export const computeDayOfMonth = (date: IsoDate): number => Number(date.slice(DAY_START));

export const getDayPartOf = (date: IsoDate): string => date.slice(DAY_START);

export const getYearOf = (date: string): string => date.slice(0, YEAR_DIGITS);

export const computeMonthNumberOf = (date: string): number => Number(date.slice(YEAR_DIGITS + 1, MONTH_LENGTH));

export const getDatePartOf = (timestamp: string): IsoDate => timestamp.slice(0, ISO_DATE_LENGTH);

export const getUtcDateOf = (date: Date): IsoDate => getDatePartOf(date.toISOString());

const datesByTime = new Map<number, IsoDate>();

function toDate(time: number): IsoDate {
  const known = datesByTime.get(time);
  if (known !== undefined) {
    return known;
  }
  const date = getUtcDateOf(new Date(time));
  datesByTime.set(time, date);
  return date;
}

export const addDays = (date: IsoDate, days: number): IsoDate => toDate(Date.parse(date) + days * MS_PER_DAY);

export const computeDaysBetween = (from: IsoDate, to: IsoDate): number => (Date.parse(to) - Date.parse(from)) / MS_PER_DAY;

export function addMonthsToDate(date: IsoDate, months: number): IsoDate {
  const month = addMonths(getMonthOf(date), months);
  const sameDay = `${month}-${getDayPartOf(date)}`;
  const last = getLastDayOf(month);
  return sameDay < last ? sameDay : last;
}

export const padToTwoDigits = (value: number | string): string => String(value).padStart(MONTH_AND_DAY_DIGITS, '0');

export function getCurrentMonth(now: Date = new Date()): Month {
  return getMonthOf(toIsoDate(now));
}

export const APP_TIME_ZONE = 'Europe/London';

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export function toIsoDate(date: Date): IsoDate {
  return dayFormat.format(date);
}

type MonthParts = readonly [year: number, monthNumber: number];

const partsByMonth = new Map<Month, MonthParts>();

function splitMonth(month: Month): MonthParts {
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

function toMonth(index: number): Month {
  const known = monthsByIndex.get(index);
  if (known !== undefined) {
    return known;
  }
  const year = Math.floor(index / MONTHS_PER_YEAR);
  const month = `${String(year).padStart(YEAR_DIGITS, '0')}-${padToTwoDigits((index % MONTHS_PER_YEAR) + 1)}`;
  monthsByIndex.set(index, month);
  return month;
}

export function addMonths(month: Month, delta: number): Month {
  const [year, monthNumber] = splitMonth(month);
  return toMonth(year * MONTHS_PER_YEAR + (monthNumber - 1) + delta);
}

export function computeMonthsBetween(from: Month, to: Month): number {
  const [fromYear, fromMonth] = splitMonth(from);
  const [toYear, toMonth] = splitMonth(to);
  return (toYear - fromYear) * MONTHS_PER_YEAR + toMonth - fromMonth;
}

const lastDays = new Map<Month, IsoDate>();

export function getLastDayOf(month: Month): IsoDate {
  const known = lastDays.get(month);
  if (known !== undefined) {
    return known;
  }
  const [year, monthNumber] = splitMonth(month);
  const last = `${month}-${padToTwoDigits(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate())}`;
  lastDays.set(month, last);
  return last;
}

export function listMonths(start: Month, end: Month): Month[] {
  const count = Math.max(computeMonthsBetween(start, end) + 1, 0);
  return Array.from({ length: count }, (_unused, index) => addMonths(start, index));
}

const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function formatMonth(month: Month): string {
  const [year, monthNumber] = splitMonth(month);
  return monthFormat.format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}
