import { formatMoney, parseMoney, type Minor } from '@budget/core';

export const money = (amount: Minor, currency = 'GBP') => formatMoney(amount, currency);

/** Parses what someone typed into a money field. Returns null if it isn't a number. */
export function parseMoneyInput(value: string): Minor | null {
  const cleaned = value.replace(/[£€$\s]/g, '');
  if (cleaned === '') return 0;
  try {
    return parseMoney(cleaned);
  } catch {
    return null;
  }
}

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

export function amountColor(amount: Minor): string | undefined {
  if (amount < 0) return 'red';
  if (amount > 0) return 'teal';
  return 'dimmed';
}
