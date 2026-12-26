import { currentMonth, formatMoney, type Minor, monthNumberOf } from '@budget/core';

export const money = (amount: Minor, currency = 'GBP') => formatMoney({ amount, currency });

export const whole = (amount: Minor) => money(amount).replace(/\.00$/, '');

const inUtc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });

const DATE = inUtc({ day: 'numeric', month: 'short', year: 'numeric' });
const DAY_AND_MONTH = inUtc({ day: 'numeric', month: 'short' });
const MONTH_ALONE = inUtc({ month: 'short' });
const MONTH_AND_YEAR = inUtc({ month: 'short', year: 'numeric' });
const WEEKDAY = inUtc({ weekday: 'short', day: 'numeric', month: 'short' });
const SHORT_MONTH = inUtc({ month: 'short', year: '2-digit' });

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const DAY_AND_TIME = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const midnight = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

export const formatDate = (isoDate: string) => DATE.format(midnight(isoDate));

export const dayMonth = (isoDate: string) => DAY_AND_MONTH.format(midnight(isoDate));

const YEAR_LENGTH = 4;

export const shortDate = (isoDate: string) => (isoDate.startsWith(currentMonth().slice(0, YEAR_LENGTH)) ? dayMonth : formatDate)(isoDate);

export const monthLabel = (isoDate: string) => (monthNumberOf(isoDate) === 1 ? MONTH_AND_YEAR : MONTH_ALONE).format(midnight(isoDate));

export const days = (count: number) => `${String(count)} ${count === 1 ? 'day' : 'days'}`;

export const dayOf = (isoDate: string) => WEEKDAY.format(midnight(isoDate));

export function amountType(amount: Minor): 'danger' | 'success' | 'secondary' {
  if (amount < 0) {
    return 'danger';
  }
  if (amount > 0) {
    return 'success';
  }
  return 'secondary';
}

export const shortMonth = (month: string) => SHORT_MONTH.format(midnight(`${month}-01`));

export const timeOrDay = (at: number) =>
  (new Date(at).toDateString() === new Date().toDateString() ? TIME : DAY_AND_TIME).format(new Date(at));
