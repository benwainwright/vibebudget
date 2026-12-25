import { formatMoney, type Minor, monthNumberOf } from '@budget/core';

export const money = (amount: Minor, currency = 'GBP') => formatMoney({ amount, currency });

export const whole = (amount: Minor) => money(amount).replace(/\.00$/, '');

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

export const dayMonth = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`));

export const monthLabel = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    ...(monthNumberOf(isoDate) === 1 && { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`));

export const days = (count: number) => `${String(count)} ${count === 1 ? 'day' : 'days'}`;

export const dayOf = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );

export function amountType(amount: Minor): 'danger' | 'success' | 'secondary' {
  if (amount < 0) {
    return 'danger';
  }
  if (amount > 0) {
    return 'success';
  }
  return 'secondary';
}

export const shortMonth = (month: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
