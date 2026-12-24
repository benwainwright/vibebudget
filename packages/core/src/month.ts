/** A budget month in the form "YYYY-MM". */
export type Month = string;

/** A calendar date in the form "YYYY-MM-DD". */
export type IsoDate = string;

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function isMonth(value: string): boolean {
  return MONTH.test(value);
}

export function isIsoDate(value: string): boolean {
  return DATE.test(value) && Number(value.slice(8)) <= Number(lastDayOf(monthOf(value)).slice(8));
}

export function monthOf(date: IsoDate): Month {
  return date.slice(0, 7);
}

export function currentMonth(now: Date = new Date()): Month {
  return toIsoDate(now).slice(0, 7);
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
  const index = year * 12 + (monthNumber - 1) + delta;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}`;
}

/** The month's last day. */
export function lastDayOf(month: Month): IsoDate {
  const [year, monthNumber] = parts(month);
  return `${month}-${String(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()).padStart(2, '0')}`;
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
