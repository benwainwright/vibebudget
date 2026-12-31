import { getCurrentMonth, formatMoney, type Minor, computeMonthNumberOf } from '@budget/core';

export const formatMoneyAmount = (amount: Minor, currency = 'GBP') => formatMoney({ amount, currency });

export const formatCell = (amount: Minor, show: (amount: Minor) => string = formatMoneyAmount) => (amount === 0 ? '–' : show(amount));

export const formatWhole = (amount: Minor, currency?: string) => formatMoneyAmount(amount, currency).replace(/\.00$/, '');

const createUtcFormat = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });

const DATE = createUtcFormat({ day: 'numeric', month: 'short', year: 'numeric' });
const DAY_AND_MONTH = createUtcFormat({ day: 'numeric', month: 'short' });
const MONTH_ALONE = createUtcFormat({ month: 'short' });
const MONTH_AND_YEAR = createUtcFormat({ month: 'short', year: 'numeric' });

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const DAY_AND_TIME = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const toMidnight = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

export const formatDayMonth = (isoDate: string) => DAY_AND_MONTH.format(toMidnight(isoDate));

const YEAR_LENGTH = 4;

const isThisYear = (isoDate: string) => isoDate.startsWith(getCurrentMonth().slice(0, YEAR_LENGTH));

export const formatDate = (isoDate: string) => (isThisYear(isoDate) ? DAY_AND_MONTH : DATE).format(toMidnight(isoDate));

export const formatDates = ({ from, to }: { from: string; to: string }) => `${formatDate(from)} to ${formatDate(to)}`;

export const describeMonthLabel = (isoDate: string) =>
  (computeMonthNumberOf(isoDate) === 1 ? MONTH_AND_YEAR : MONTH_ALONE).format(toMidnight(isoDate));

export const formatDays = (count: number) => `${String(count)} ${count === 1 ? 'day' : 'days'}`;

export function getAmountType(amount: Minor): 'danger' | 'success' | 'secondary' {
  if (amount < 0) {
    return 'danger';
  }
  if (amount > 0) {
    return 'success';
  }
  return 'secondary';
}

export const formatShortMonth = (month: string) => MONTH_AND_YEAR.format(toMidnight(`${month}-01`));

const WEEKDAY_THIS_YEAR = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const WEEKDAY_ANY_YEAR = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const formatTime = (iso: string) => TIME.format(new Date(iso));

export const formatDayAndTime = (iso: string) => DAY_AND_TIME.format(new Date(iso));

export const formatDayHeading = (at: Date) =>
  (at.getFullYear() === new Date().getFullYear() ? WEEKDAY_THIS_YEAR : WEEKDAY_ANY_YEAR).format(at);

export const timeOrDay = (at: number) =>
  (new Date(at).toDateString() === new Date().toDateString() ? TIME : DAY_AND_TIME).format(new Date(at));
