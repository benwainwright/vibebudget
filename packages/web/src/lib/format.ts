import { currentMonth, formatMoney, type Minor, monthNumberOf } from '@budget/core';

export const money = (amount: Minor, currency = 'GBP') => formatMoney({ amount, currency });

export const cell = (amount: Minor, show: (amount: Minor) => string = money) =>
  amount === 0 ? '–' : show(amount);

export const whole = (amount: Minor, currency?: string) =>
  money(amount, currency).replace(/\.00$/, '');

const inUtc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });

const DATE = inUtc({ day: 'numeric', month: 'short', year: 'numeric' });
const DAY_AND_MONTH = inUtc({ day: 'numeric', month: 'short' });
const MONTH_ALONE = inUtc({ month: 'short' });
const MONTH_AND_YEAR = inUtc({ month: 'short', year: 'numeric' });

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const DAY_AND_TIME = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

const midnight = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

export const dayMonth = (isoDate: string) => DAY_AND_MONTH.format(midnight(isoDate));

const YEAR_LENGTH = 4;

const isThisYear = (isoDate: string) => isoDate.startsWith(currentMonth().slice(0, YEAR_LENGTH));

export const formatDate = (isoDate: string) =>
  (isThisYear(isoDate) ? DAY_AND_MONTH : DATE).format(midnight(isoDate));

export const monthLabel = (isoDate: string) =>
  (monthNumberOf(isoDate) === 1 ? MONTH_AND_YEAR : MONTH_ALONE).format(midnight(isoDate));

export const days = (count: number) => `${String(count)} ${count === 1 ? 'day' : 'days'}`;

export function amountType(amount: Minor): 'danger' | 'success' | 'secondary' {
  if (amount < 0) {
    return 'danger';
  }
  if (amount > 0) {
    return 'success';
  }
  return 'secondary';
}

export const shortMonth = (month: string) => MONTH_AND_YEAR.format(midnight(`${month}-01`));

const WEEKDAY_THIS_YEAR = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const WEEKDAY_ANY_YEAR = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export const formatTime = (iso: string) => TIME.format(new Date(iso));

export const formatDayAndTime = (iso: string) => DAY_AND_TIME.format(new Date(iso));

export const dayHeading = (at: Date) =>
  (at.getFullYear() === new Date().getFullYear() ? WEEKDAY_THIS_YEAR : WEEKDAY_ANY_YEAR).format(at);

export const timeOrDay = (at: number) =>
  (new Date(at).toDateString() === new Date().toDateString() ? TIME : DAY_AND_TIME).format(
    new Date(at),
  );
